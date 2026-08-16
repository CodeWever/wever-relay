import { createHash } from "node:crypto";
import type { AuthorityLevel, MemoryType, Provenance } from "../../core/src/types.js";
import type { DatabasePacketSection, PacketMemory, PersistedPacketContent, PreparedHandoff, ProductionHandoffRepository, ProductionHandoffResult } from "../../production/src/types.js";
import type { SqlExecutor, TransactionalDatabase } from "./database.js";
import { retrieveActiveProjectMemory } from "./retrieval.js";
import { atWorkflowStage } from "../../production/src/diagnostics.js";

interface RetrievedMemoryRow {
  id: string;
  session_id: string;
  actor_id: string;
  type: MemoryType;
  authority: AuthorityLevel;
  content: string;
  reasoning: string | null;
  content_sha256: string;
  provenance_type: Provenance["sourceKind"];
  provenance_uri: string | null;
  captured_at: Date | string;
  cosine_distance: number | string;
}

interface ExistingHandoffRow {
  request_id: string;
  packet_id: string;
  packet_content: unknown;
  acknowledgment_id: string;
}

export class CockroachRelayRepository implements ProductionHandoffRepository {
  constructor(private readonly database: TransactionalDatabase, private readonly retrievalLimit = 20) {
    if (!Number.isInteger(retrievalLimit) || retrievalLimit < 1 || retrievalLimit > 100) throw new Error("retrievalLimit must be between 1 and 100");
  }

  async findCompleted(projectId: string, idempotencyKey: string, receivingActorId: string): Promise<ProductionHandoffResult | undefined> {
    const rows = await this.database.query<ExistingHandoffRow>(`
SELECT r.id AS request_id, p.id AS packet_id, p.packet_content,
       a.id AS acknowledgment_id
FROM continuation_requests AS r
JOIN continuation_packets AS p
  ON p.project_id = r.project_id AND p.request_id = r.id
JOIN packet_acknowledgments AS a
  ON a.project_id = p.project_id AND a.packet_id = p.id
WHERE r.project_id = $1::UUID
  AND r.idempotency_key = $2
  AND a.actor_id = $3::UUID
LIMIT 1
`, [projectId, idempotencyKey, receivingActorId]);
    const row = rows[0];
    if (row === undefined) return undefined;
    const packet = parsePacketContent(row.packet_content);
    return {
      projectId,
      requestId: row.request_id,
      packetId: row.packet_id,
      acknowledgmentId: row.acknowledgment_id,
      retrievedMemoryIds: unique(packet.citations.map(({ memoryId }) => memoryId)),
      packet,
      replayed: true
    };
  }

  persist(prepared: PreparedHandoff): Promise<ProductionHandoffResult> {
    return this.database.transaction(async (transaction) => {
      await atWorkflowStage("identity_persistence", () => persistIdentityAndSession(transaction, prepared));
      const evidenceIds = await atWorkflowStage("evidence_persistence", () => persistEvidence(transaction, prepared));
      await persistMemories(transaction, prepared, evidenceIds);
      await atWorkflowStage("relationship_persistence", () => persistSupersession(transaction, prepared));
      await atWorkflowStage("request_persistence", () => transaction.query(`
INSERT INTO continuation_requests
  (id, project_id, actor_id, goal, goal_sha256, idempotency_key, status)
VALUES ($1::UUID, $2::UUID, $3::UUID, $4, $5, $6, 'pending')
ON CONFLICT (id) DO NOTHING
`, [prepared.requestId, prepared.input.projectId, prepared.receivingActorId, prepared.input.goal, sha256(prepared.input.goal), prepared.input.idempotencyKey]));
      await atWorkflowStage("request_persistence", () => insertAudit(transaction, prepared.auditIds.retrievalRequested, prepared.input.projectId, prepared.receivingActorId, "retrieval_requested", prepared.requestId, { goalSha256: sha256(prepared.input.goal) }));

      const retrieved = await atWorkflowStage("semantic_retrieval", () => retrieveActiveProjectMemory<RetrievedMemoryRow>(
        transaction,
        prepared.input.projectId,
        vectorLiteral(prepared.goalEmbedding),
        this.retrievalLimit
      ));
      const retrievedMemoryIds = retrieved.map(({ id }) => id);
      await atWorkflowStage("semantic_retrieval", () => insertAudit(transaction, prepared.auditIds.memoryRetrieved, prepared.input.projectId, prepared.receivingActorId, "memory_retrieved", prepared.requestId, { memoryIds: retrievedMemoryIds }));

      const packet = buildPacket(retrieved);
      const packetJson = JSON.stringify(packet);
      await atWorkflowStage("packet_persistence", () => transaction.query(`
INSERT INTO continuation_packets
  (id, project_id, request_id, packet_content, packet_sha256)
VALUES ($1::UUID, $2::UUID, $3::UUID, $4::JSONB, $5)
ON CONFLICT (id) DO NOTHING
`, [prepared.packetId, prepared.input.projectId, prepared.requestId, packetJson, sha256(packetJson)]));
      for (const citation of packet.citations) {
        await atWorkflowStage("packet_persistence", () => transaction.query(`
INSERT INTO packet_citations
  (project_id, packet_id, memory_id, section, ordinal)
VALUES ($1::UUID, $2::UUID, $3::UUID, $4, $5)
ON CONFLICT (project_id, packet_id, section, ordinal) DO NOTHING
`, [prepared.input.projectId, prepared.packetId, citation.memoryId, citation.section, citation.ordinal]));
      }
      await atWorkflowStage("packet_persistence", () => insertAudit(transaction, prepared.auditIds.packetCreated, prepared.input.projectId, prepared.receivingActorId, "packet_created", prepared.packetId, { requestId: prepared.requestId, citedMemoryIds: packet.citations.map(({ memoryId }) => memoryId) }));

      await atWorkflowStage("acknowledgment_persistence", () => transaction.query(`
INSERT INTO packet_acknowledgments (id, project_id, packet_id, actor_id)
VALUES ($1::UUID, $2::UUID, $3::UUID, $4::UUID)
ON CONFLICT (id) DO NOTHING
`, [prepared.acknowledgmentId, prepared.input.projectId, prepared.packetId, prepared.receivingActorId]));
      await atWorkflowStage("acknowledgment_persistence", () => insertAudit(transaction, prepared.auditIds.packetAcknowledged, prepared.input.projectId, prepared.receivingActorId, "packet_acknowledged", prepared.packetId, { acknowledgmentId: prepared.acknowledgmentId }));
      await atWorkflowStage("workflow_finalization", () => transaction.query("UPDATE continuation_requests SET status = 'completed', completed_at = now() WHERE project_id = $1::UUID AND id = $2::UUID", [prepared.input.projectId, prepared.requestId]));
      await atWorkflowStage("workflow_finalization", () => transaction.query("UPDATE work_sessions SET ended_at = now() WHERE project_id = $1::UUID AND id = $2::UUID", [prepared.input.projectId, prepared.sessionId]));

      return {
        projectId: prepared.input.projectId,
        requestId: prepared.requestId,
        packetId: prepared.packetId,
        acknowledgmentId: prepared.acknowledgmentId,
        retrievedMemoryIds,
        packet,
        replayed: false
      };
    });
  }
}

async function persistIdentityAndSession(transaction: SqlExecutor, prepared: PreparedHandoff): Promise<void> {
  await transaction.query("INSERT INTO projects (id, name) VALUES ($1::UUID, $2) ON CONFLICT (id) DO NOTHING", [prepared.input.projectId, prepared.input.projectName]);
  await transaction.query(`
INSERT INTO actors (id, project_id, display_name, kind)
VALUES ($1::UUID, $2::UUID, $3, 'agent')
ON CONFLICT (id) DO NOTHING
`, [prepared.recordingActorId, prepared.input.projectId, prepared.input.recordingActorName]);
  await transaction.query(`
INSERT INTO actors (id, project_id, display_name, kind)
VALUES ($1::UUID, $2::UUID, $3, 'agent')
ON CONFLICT (id) DO NOTHING
`, [prepared.receivingActorId, prepared.input.projectId, prepared.input.receivingActorName]);
  await transaction.query(`
INSERT INTO work_sessions (id, project_id, actor_id)
VALUES ($1::UUID, $2::UUID, $3::UUID)
ON CONFLICT (id) DO NOTHING
`, [prepared.sessionId, prepared.input.projectId, prepared.recordingActorId]);
}

async function persistEvidence(transaction: SqlExecutor, prepared: PreparedHandoff): Promise<ReadonlyMap<string, string>> {
  const ids = new Map<string, string>();
  for (const evidence of prepared.evidence) {
    const inserted = await transaction.query<{ id: string }>(`
INSERT INTO evidence_references
  (id, project_id, storage_uri, media_type, content_sha256, byte_length)
VALUES ($1::UUID, $2::UUID, $3, $4, $5, $6)
ON CONFLICT (project_id, content_sha256) DO NOTHING
RETURNING id
`, [evidence.id, prepared.input.projectId, evidence.storageUri, evidence.mediaType, evidence.contentSha256, evidence.byteLength]);
    const existing = inserted[0] ?? (await transaction.query<{ id: string }>(
      "SELECT id FROM evidence_references WHERE project_id = $1::UUID AND content_sha256 = $2",
      [prepared.input.projectId, evidence.contentSha256]
    ))[0];
    if (existing === undefined) throw new Error("Evidence reference could not be persisted");
    ids.set(evidence.key, existing.id);
  }
  return ids;
}

async function persistMemories(transaction: SqlExecutor, prepared: PreparedHandoff, evidenceIds: ReadonlyMap<string, string>): Promise<void> {
  for (const memory of prepared.memories) {
    await atWorkflowStage("memory_persistence", () => transaction.query(`
INSERT INTO memory_records
  (id, project_id, session_id, actor_id, type, authority, content, reasoning,
   content_sha256, provenance_type, provenance_uri)
VALUES ($1::UUID, $2::UUID, $3::UUID, $4::UUID, $5, $6, $7, $8, $9, $10, $11)
ON CONFLICT (id) DO NOTHING
`, [memory.id, prepared.input.projectId, prepared.sessionId, prepared.recordingActorId, memory.type, memory.authority, memory.content, memory.reasoning ?? null, memory.contentSha256, memory.provenanceType, memory.provenanceUri ?? null]));
    await atWorkflowStage("embedding_persistence", () => transaction.query(`
INSERT INTO memory_embeddings
  (project_id, memory_id, embedding_model, embedding)
VALUES ($1::UUID, $2::UUID, $3, $4::VECTOR)
ON CONFLICT (project_id, memory_id) DO NOTHING
`, [prepared.input.projectId, memory.id, prepared.embeddingModel, vectorLiteral(memory.embedding)]));
    for (const evidenceKey of memory.evidenceKeys ?? []) {
      const evidenceId = evidenceIds.get(evidenceKey);
      if (evidenceId === undefined) throw new Error(`Missing prepared evidence: ${evidenceKey}`);
      await atWorkflowStage("relationship_persistence", () => transaction.query(`
INSERT INTO memory_evidence (project_id, memory_id, evidence_id)
VALUES ($1::UUID, $2::UUID, $3::UUID)
ON CONFLICT (project_id, memory_id, evidence_id) DO NOTHING
`, [prepared.input.projectId, memory.id, evidenceId]));
    }
  }
}

async function persistSupersession(transaction: SqlExecutor, prepared: PreparedHandoff): Promise<void> {
  const supersession = prepared.input.supersession;
  if (supersession === undefined || prepared.supersessionId === null) return;
  const memories = new Map(prepared.memories.map((memory) => [memory.key, memory.id]));
  const supersededMemoryId = memories.get(supersession.supersededMemoryKey);
  const supersedingMemoryId = memories.get(supersession.supersedingMemoryKey);
  if (supersededMemoryId === undefined || supersedingMemoryId === undefined) throw new Error("Supersession references an unknown memory");
  await transaction.query(`
INSERT INTO memory_supersessions
  (id, project_id, superseded_memory_id, superseding_memory_id, actor_id, reason)
VALUES ($1::UUID, $2::UUID, $3::UUID, $4::UUID, $5::UUID, $6)
ON CONFLICT (id) DO NOTHING
`, [prepared.supersessionId, prepared.input.projectId, supersededMemoryId, supersedingMemoryId, prepared.recordingActorId, supersession.reason]);
}

async function insertAudit(transaction: SqlExecutor, id: string, projectId: string, actorId: string, type: string, subjectId: string, details: Readonly<Record<string, unknown>>): Promise<void> {
  const serialized = JSON.stringify(details);
  await transaction.query(`
INSERT INTO audit_events
  (id, project_id, actor_id, type, subject_id, details, content_sha256)
VALUES ($1::UUID, $2::UUID, $3::UUID, $4, $5::UUID, $6::JSONB, $7)
ON CONFLICT (id) DO NOTHING
`, [id, projectId, actorId, type, subjectId, serialized, sha256(serialized)]);
}

function buildPacket(rows: readonly RetrievedMemoryRow[]): PersistedPacketContent {
  const memories = rows.map(toPacketMemory);
  const byType = (type: MemoryType): PacketMemory[] => memories.filter((memory) => memory.type === type);
  const objective = newest(byType("objective")) ?? null;
  const nextAuthorizedAction = newest(byType("authorized_next_step")) ?? null;
  const constraints = byType("constraint");
  const decisions = byType("decision");
  const failedApproaches = byType("failed_approach");
  const evidence = byType("evidence");
  const openQuestions = byType("open_question");
  const citations = [
    ...citationsFor("objective", objective === null ? [] : [objective]),
    ...citationsFor("constraints", constraints),
    ...citationsFor("decisions", decisions),
    ...citationsFor("failed_approaches", failedApproaches),
    ...citationsFor("evidence", evidence),
    ...citationsFor("open_questions", openQuestions),
    ...citationsFor("next_authorized_action", nextAuthorizedAction === null ? [] : [nextAuthorizedAction])
  ];
  return { objective, constraints, decisions, failedApproaches, evidence, openQuestions, nextAuthorizedAction, citations };
}

function citationsFor(section: DatabasePacketSection, memories: readonly PacketMemory[]): Array<{ memoryId: string; section: DatabasePacketSection; ordinal: number }> {
  return memories.map(({ id: memoryId }, ordinal) => ({ memoryId, section, ordinal }));
}

function toPacketMemory(row: RetrievedMemoryRow): PacketMemory {
  return {
    id: row.id,
    type: row.type,
    authority: row.authority,
    content: row.content,
    reasoning: row.reasoning,
    contentSha256: row.content_sha256,
    provenanceType: row.provenance_type,
    provenanceUri: row.provenance_uri,
    capturedAt: row.captured_at instanceof Date ? row.captured_at.toISOString() : row.captured_at
  };
}

function newest(memories: readonly PacketMemory[]): PacketMemory | undefined {
  return [...memories].sort((left, right) => right.capturedAt.localeCompare(left.capturedAt))[0];
}

function vectorLiteral(embedding: readonly number[]): string {
  if (embedding.length !== 1536 || !embedding.every(Number.isFinite)) throw new Error("CockroachDB embeddings must contain exactly 1536 finite values");
  return `[${embedding.join(",")}]`;
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function unique(values: readonly string[]): string[] {
  return [...new Set(values)];
}

function parsePacketContent(value: unknown): PersistedPacketContent {
  const parsed = typeof value === "string" ? JSON.parse(value) as unknown : value;
  if (typeof parsed !== "object" || parsed === null || !("citations" in parsed) || !Array.isArray(parsed.citations)) throw new Error("Stored packet content is invalid");
  return parsed as unknown as PersistedPacketContent;
}

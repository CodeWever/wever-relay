import type { Acknowledgment, Actor, AuthorityLevel, AuditEvent, ContinuationPacket, ContinuationRequest, EmbeddingProvider, EvidenceReference, MemoryRecord, MemoryType, PacketCitation, PacketSection, Project, Provenance, Supersession, WorkSession } from "./types.js";
import type { RelayStore } from "./store.js";
import { assertProjectScope, ids, now, sha256 } from "./store.js";

const authorityRank: Record<AuthorityLevel, number> = { observation: 0, proposal: 1, approved: 2, mandated: 3 };

export class RelayService {
  constructor(private readonly store: RelayStore, private readonly embeddings: EmbeddingProvider) {}

  createProject(name: string): Project {
    const project = { id: ids.next(), name, createdAt: now() };
    this.store.projects.push(project);
    return project;
  }

  createActor(projectId: string, name: string, kind: Actor["kind"]): Actor {
    this.requireProject(projectId);
    const actor = { id: ids.next(), projectId, name, kind };
    this.store.actors.push(actor);
    return actor;
  }

  startSession(projectId: string, actorId: string): WorkSession {
    this.requireActor(projectId, actorId);
    const session = { id: ids.next(), projectId, actorId, startedAt: now() };
    this.store.sessions.push(session);
    return session;
  }

  async recordMemory(input: { projectId: string; sessionId: string; actorId: string; type: MemoryType; authority: AuthorityLevel; content: string; reasoning?: string; provenance: Provenance; evidenceReferenceIds?: readonly string[] }): Promise<MemoryRecord> {
    this.requireSession(input.projectId, input.sessionId, input.actorId);
    if (input.type === "authorized_next_step" && authorityRank[input.authority] < authorityRank.approved) throw new Error("Authorized next steps require approved or mandated authority");
    const record: MemoryRecord = {
      id: ids.next(), projectId: input.projectId, sessionId: input.sessionId, actorId: input.actorId,
      type: input.type, authority: input.authority, content: input.content, contentSha256: sha256(input.content),
      provenance: input.provenance, evidenceReferenceIds: input.evidenceReferenceIds ?? [], createdAt: now(),
      ...(input.reasoning === undefined ? {} : { reasoning: input.reasoning })
    };
    for (const evidenceId of record.evidenceReferenceIds) this.requireEvidence(input.projectId, evidenceId);
    this.store.memories.push(record);
    this.store.embeddings.set(record.id, await this.embeddings.embed(`${record.type} ${record.content} ${record.reasoning ?? ""}`));
    return record;
  }

  supersede(input: { projectId: string; supersededMemoryId: string; supersedingMemoryId: string; actorId: string; reason: string }): Supersession {
    this.requireActor(input.projectId, input.actorId);
    this.requireMemory(input.projectId, input.supersededMemoryId);
    this.requireMemory(input.projectId, input.supersedingMemoryId);
    if (input.supersededMemoryId === input.supersedingMemoryId) throw new Error("A memory cannot supersede itself");
    if (this.store.supersessions.some((link) => link.projectId === input.projectId && link.supersededMemoryId === input.supersededMemoryId)) throw new Error("A memory can be superseded only once");
    let cursor = input.supersedingMemoryId;
    const visited = new Set<string>();
    while (cursor !== input.supersededMemoryId) {
      if (visited.has(cursor)) throw new Error("Existing supersession graph contains a cycle");
      visited.add(cursor);
      const next = this.store.supersessions.find((link) => link.projectId === input.projectId && link.supersededMemoryId === cursor);
      if (next === undefined) break;
      cursor = next.supersedingMemoryId;
    }
    if (cursor === input.supersededMemoryId) throw new Error("Supersession cycles are forbidden");
    const link = { id: ids.next(), ...input, createdAt: now() };
    this.store.supersessions.push(link);
    return link;
  }

  addEvidence(reference: EvidenceReference): void {
    this.requireProject(reference.projectId);
    this.store.evidence.push(reference);
  }

  async requestContinuation(projectId: string, actorId: string, goal: string): Promise<ContinuationPacket> {
    this.requireActor(projectId, actorId);
    const request: ContinuationRequest = { id: ids.next(), projectId, actorId, goal, createdAt: now() };
    this.store.requests.push(request);
    this.audit(projectId, actorId, "retrieval_requested", request.id, { goalSha256: sha256(goal) });

    const active = this.activeMemories(projectId);
    const goalEmbedding = await this.embeddings.embed(goal);
    const scored = active.map((memory) => ({ memory, score: cosine(goalEmbedding, this.store.embeddings.get(memory.id) ?? []) }));
    const selected = scored.filter(({ memory, score }) => score > 0 || alwaysInclude(memory.type)).sort((a, b) => b.score - a.score).map(({ memory }) => memory);
    this.audit(projectId, actorId, "memory_retrieved", request.id, { memoryIds: selected.map(({ id }) => id) });

    const byType = (type: MemoryType): MemoryRecord[] => selected.filter((memory) => memory.type === type);
    const objective = newest(byType("objective"));
    const authorized = byType("authorized_next_step").filter((memory) => authorityRank[memory.authority] >= authorityRank.approved);
    const nextAuthorizedAction = newest(authorized);
    const sections: Array<[PacketSection, MemoryRecord[]]> = [
      ["objective", objective === undefined ? [] : [objective]], ["constraints", byType("constraint")], ["decisions", byType("decision")],
      ["failedApproaches", byType("failed_approach")], ["evidence", byType("evidence")], ["openQuestions", byType("open_question")],
      ["nextAuthorizedAction", nextAuthorizedAction === undefined ? [] : [nextAuthorizedAction]]
    ];
    const citations: PacketCitation[] = sections.flatMap(([section, memories]) => memories.map(({ id: memoryId }) => ({ memoryId, section })));
    const packet: ContinuationPacket = {
      id: ids.next(), requestId: request.id, projectId,
      ...(objective === undefined ? {} : { objective }), constraints: byType("constraint"), decisions: byType("decision"),
      failedApproaches: byType("failed_approach"), evidence: byType("evidence"), openQuestions: byType("open_question"),
      ...(nextAuthorizedAction === undefined ? {} : { nextAuthorizedAction }), citations, createdAt: now()
    };
    this.store.packets.push(packet);
    this.audit(projectId, actorId, "packet_created", packet.id, { requestId: request.id, citedMemoryIds: citations.map(({ memoryId }) => memoryId) });
    return packet;
  }

  acknowledge(projectId: string, packetId: string, actorId: string): Acknowledgment {
    this.requireActor(projectId, actorId);
    const packet = this.store.packets.find(({ id }) => id === packetId);
    if (packet === undefined) throw new Error("Unknown packet");
    assertProjectScope(projectId, packet.projectId);
    const acknowledgment = { id: ids.next(), projectId, packetId, actorId, createdAt: now() };
    this.store.acknowledgments.push(acknowledgment);
    this.audit(projectId, actorId, "packet_acknowledged", packetId, { acknowledgmentId: acknowledgment.id });
    return acknowledgment;
  }

  private activeMemories(projectId: string): MemoryRecord[] {
    const superseded = new Set(this.store.supersessions.filter((link) => link.projectId === projectId).map((link) => link.supersededMemoryId));
    return this.store.memories.filter((memory) => memory.projectId === projectId && !superseded.has(memory.id));
  }
  private audit(projectId: string, actorId: string, type: AuditEvent["type"], subjectId: string, details: AuditEvent["details"]): void {
    this.store.audit.push({ id: ids.next(), projectId, actorId, type, subjectId, details, createdAt: now() });
  }
  private requireProject(projectId: string): Project { const item = this.store.projects.find(({ id }) => id === projectId); if (item === undefined) throw new Error("Unknown project"); return item; }
  private requireActor(projectId: string, actorId: string): Actor { const item = this.store.actors.find(({ id }) => id === actorId); if (item === undefined) throw new Error("Unknown actor"); assertProjectScope(projectId, item.projectId); return item; }
  private requireSession(projectId: string, sessionId: string, actorId: string): WorkSession { const item = this.store.sessions.find(({ id }) => id === sessionId); if (item === undefined) throw new Error("Unknown session"); assertProjectScope(projectId, item.projectId); if (item.actorId !== actorId) throw new Error("Session actor mismatch"); return item; }
  private requireMemory(projectId: string, memoryId: string): MemoryRecord { const item = this.store.memories.find(({ id }) => id === memoryId); if (item === undefined) throw new Error("Unknown memory"); assertProjectScope(projectId, item.projectId); return item; }
  private requireEvidence(projectId: string, evidenceId: string): EvidenceReference { const item = this.store.evidence.find(({ id }) => id === evidenceId); if (item === undefined) throw new Error("Unknown evidence"); assertProjectScope(projectId, item.projectId); return item; }
}

function alwaysInclude(type: MemoryType): boolean { return ["objective", "constraint", "authorized_next_step"].includes(type); }
function newest(records: readonly MemoryRecord[]): MemoryRecord | undefined { return [...records].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]; }
function cosine(a: readonly number[], b: readonly number[]): number { if (a.length === 0 || a.length !== b.length) return 0; return a.reduce((sum, value, index) => sum + value * (b[index] ?? 0), 0); }

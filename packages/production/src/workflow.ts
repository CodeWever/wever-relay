import { createHash } from "node:crypto";
import { memoryTypes, type EmbeddingProvider } from "../../core/src/index.js";
import { TITAN_MAX_REVIEWED_INPUT_BYTES, TITAN_MAX_REVIEWED_INPUT_CHARACTERS } from "../../embedding-bedrock/src/limits.js";
import type { PreparedEvidence, PreparedHandoff, PreparedMemory, ProductionEvidenceInput, ProductionHandoffInput, ProductionHandoffRepository, ProductionHandoffResult, ProductionMemoryInput } from "./types.js";
import { atWorkflowStage } from "./diagnostics.js";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SHA256_PATTERN = /^[0-9a-f]{64}$/;
const MAX_MEMORIES = 25;
const MAX_EVIDENCE = 25;
const MAX_TEXT_LENGTH = 24_000;

export class HandoffInputError extends Error {}

export class ProductionHandoffService {
  constructor(private readonly repository: ProductionHandoffRepository, private readonly embeddings: EmbeddingProvider) {}

  async execute(input: ProductionHandoffInput): Promise<ProductionHandoffResult> {
    validateInput(input);
    const seed = `${input.projectId}:${input.idempotencyKey}`;
    const receivingActorId = stableUuid(`${seed}:receiving-actor`);
    const existing = await atWorkflowStage("completed_handoff_lookup", () =>
      this.repository.findCompleted(input.projectId, input.idempotencyKey, receivingActorId)
    );
    if (existing !== undefined) return existing;

    const evidence = prepareEvidence(input.evidence ?? [], seed);
    const evidenceIds = new Map(evidence.map((item) => [item.key, item.id]));
    const [memoryEmbeddings, goalEmbedding] = await atWorkflowStage("embedding_batch", () => Promise.all([
      Promise.all(input.memories.map((memory) => this.embeddings.embed(memoryEmbeddingText(memory)))),
      this.embeddings.embed(input.goal)
    ]));
    const memories: PreparedMemory[] = input.memories.map((memory, index) => ({
      ...memory,
      id: stableUuid(`${seed}:memory:${memory.key}`),
      contentSha256: sha256(memory.content),
      evidenceIds: (memory.evidenceKeys ?? []).map((key) => requireMappedId(evidenceIds, key)),
      embedding: requireDimension(memoryEmbeddings[index], this.embeddings.dimension)
    }));
    const prepared: PreparedHandoff = {
      input,
      recordingActorId: stableUuid(`${seed}:recording-actor`),
      receivingActorId,
      sessionId: stableUuid(`${seed}:session`),
      requestId: stableUuid(`${seed}:request`),
      packetId: stableUuid(`${seed}:packet`),
      acknowledgmentId: stableUuid(`${seed}:acknowledgment`),
      supersessionId: input.supersession === undefined ? null : stableUuid(`${seed}:supersession`),
      auditIds: {
        retrievalRequested: stableUuid(`${seed}:audit:retrieval-requested`),
        memoryRetrieved: stableUuid(`${seed}:audit:memory-retrieved`),
        packetCreated: stableUuid(`${seed}:audit:packet-created`),
        packetAcknowledged: stableUuid(`${seed}:audit:packet-acknowledged`)
      },
      evidence,
      memories,
      goalEmbedding: requireDimension(goalEmbedding, this.embeddings.dimension),
      embeddingModel: this.embeddings.name
    };
    return atWorkflowStage("transaction_begin", () => this.repository.persist(prepared));
  }
}

function validateInput(input: ProductionHandoffInput): void {
  if (typeof input !== "object" || input === null) throw new HandoffInputError("Request body must be a JSON object");
  if (typeof input.projectId !== "string" || !UUID_PATTERN.test(input.projectId)) throw new HandoffInputError("projectId must be a UUID");
  requireText(input.projectName, "projectName");
  requireText(input.recordingActorName, "recordingActorName");
  requireText(input.receivingActorName, "receivingActorName");
  requireText(input.goal, "goal");
  requireEmbeddingText(input.goal, "goal");
  requireText(input.idempotencyKey, "idempotencyKey");
  const memories: unknown = input.memories;
  const evidenceItems: unknown = input.evidence ?? [];
  if (!isUnknownArray(memories) || memories.length < 1 || memories.length > MAX_MEMORIES) throw new HandoffInputError(`memories must contain between 1 and ${MAX_MEMORIES} items`);
  if (!isUnknownArray(evidenceItems)) throw new HandoffInputError("evidence must be an array");
  if (evidenceItems.length > MAX_EVIDENCE) throw new HandoffInputError(`evidence must contain at most ${MAX_EVIDENCE} items`);

  const memoryKeys = uniqueKeys(memories, "memory");
  const evidenceKeys = uniqueKeys(evidenceItems, "evidence");
  for (const evidence of evidenceItems) validateEvidence(evidence);
  for (const memoryValue of memories) {
    validateMemory(memoryValue);
    const memory = memoryValue;
    for (const key of memory.evidenceKeys ?? []) if (!evidenceKeys.has(key)) throw new HandoffInputError(`Unknown evidence key: ${key}`);
  }
  if (input.supersession !== undefined) {
    const supersession: unknown = input.supersession;
    if (!isObject(supersession)) throw new HandoffInputError("supersession must be an object");
    requireText(supersession.reason, "supersession.reason");
    requireText(supersession.supersededMemoryKey, "supersession.supersededMemoryKey");
    requireText(supersession.supersedingMemoryKey, "supersession.supersedingMemoryKey");
    if (!memoryKeys.has(supersession.supersededMemoryKey)) throw new HandoffInputError("Unknown superseded memory key");
    if (!memoryKeys.has(supersession.supersedingMemoryKey)) throw new HandoffInputError("Unknown superseding memory key");
    if (supersession.supersededMemoryKey === supersession.supersedingMemoryKey) throw new HandoffInputError("A memory cannot supersede itself");
  }
}

function validateEvidence(value: unknown): asserts value is ProductionEvidenceInput {
  if (!isObject(value)) throw new HandoffInputError("Each evidence item must be an object");
  const evidence = value;
  requireText(evidence.key, "evidence.key");
  requireText(evidence.storageUri, "evidence.storageUri");
  requireText(evidence.mediaType, "evidence.mediaType");
  requireText(evidence.contentSha256, "evidence.contentSha256");
  if (!SHA256_PATTERN.test(evidence.contentSha256)) throw new HandoffInputError("evidence.contentSha256 must be lowercase SHA-256 hex");
  if (evidence.byteLength !== undefined && (typeof evidence.byteLength !== "number" || !Number.isSafeInteger(evidence.byteLength) || evidence.byteLength < 0)) throw new HandoffInputError("evidence.byteLength must be a nonnegative safe integer");
}

function validateMemory(value: unknown): asserts value is ProductionMemoryInput {
  if (!isObject(value)) throw new HandoffInputError("Each memory must be an object");
  const memory = value;
  requireText(memory.key, "memory.key");
  requireText(memory.content, "memory.content");
  if (typeof memory.type !== "string" || !(memoryTypes as readonly string[]).includes(memory.type)) throw new HandoffInputError("memory.type is invalid");
  if (typeof memory.authority !== "string" || !["observation", "proposal", "approved", "mandated"].includes(memory.authority)) throw new HandoffInputError("memory.authority is invalid");
  if (typeof memory.provenanceType !== "string" || !["human_instruction", "agent_observation", "tool_result", "document"].includes(memory.provenanceType)) throw new HandoffInputError("memory.provenanceType is invalid");
  if (memory.reasoning !== undefined) requireText(memory.reasoning, "memory.reasoning");
  if (memory.provenanceUri !== undefined) requireText(memory.provenanceUri, "memory.provenanceUri");
  if (memory.evidenceKeys !== undefined && (!isUnknownArray(memory.evidenceKeys) || !memory.evidenceKeys.every((key) => typeof key === "string"))) throw new HandoffInputError("memory.evidenceKeys must be an array of strings");
  if (memory.type === "authorized_next_step" && memory.authority !== "approved" && memory.authority !== "mandated") {
    throw new HandoffInputError("Authorized next steps require approved or mandated authority");
  }
  const embeddingText = [memory.type, memory.content, memory.reasoning].filter((item): item is string => typeof item === "string").join("\n");
  requireEmbeddingText(embeddingText, `memory ${memory.key} combined type, content, and reasoning`);
}

function requireText(value: unknown, name: string): asserts value is string {
  if (typeof value !== "string" || value.trim().length === 0) throw new HandoffInputError(`${name} must not be empty`);
  if (value.length > MAX_TEXT_LENGTH) throw new HandoffInputError(`${name} exceeds ${MAX_TEXT_LENGTH} characters`);
}

function requireEmbeddingText(value: string, name: string): void {
  if (value.length > TITAN_MAX_REVIEWED_INPUT_CHARACTERS || Buffer.byteLength(value, "utf8") > TITAN_MAX_REVIEWED_INPUT_BYTES) {
    throw new HandoffInputError(`${name} exceeds the reviewed Titan limit of ${TITAN_MAX_REVIEWED_INPUT_CHARACTERS} characters or ${TITAN_MAX_REVIEWED_INPUT_BYTES} UTF-8 bytes`);
  }
}

function uniqueKeys(items: readonly unknown[], label: string): Set<string> {
  const keys = new Set<string>();
  for (const item of items) {
    if (!isObject(item) || typeof item.key !== "string" || item.key.trim().length === 0) throw new HandoffInputError(`Each ${label} item requires a key`);
    if (keys.has(item.key)) throw new HandoffInputError(`Duplicate ${label} key: ${item.key}`);
    keys.add(item.key);
  }
  return keys;
}

function prepareEvidence(items: readonly ProductionEvidenceInput[], seed: string): PreparedEvidence[] {
  return items.map((item) => ({ ...item, id: stableUuid(`${seed}:evidence:${item.key}`), byteLength: item.byteLength ?? null }));
}

function requireMappedId(ids: ReadonlyMap<string, string>, key: string): string {
  const id = ids.get(key);
  if (id === undefined) throw new HandoffInputError(`Unknown evidence key: ${key}`);
  return id;
}

function requireDimension(embedding: readonly number[] | undefined, expected: number): readonly number[] {
  if (embedding === undefined || embedding.length !== expected || !embedding.every(Number.isFinite)) throw new Error(`Embedding provider must return exactly ${expected} finite values`);
  return embedding;
}

function memoryEmbeddingText(memory: ProductionMemoryInput): string {
  return [memory.type, memory.content, memory.reasoning].filter((value): value is string => value !== undefined).join("\n");
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function stableUuid(seed: string): string {
  const bytes = createHash("sha256").update(seed).digest().subarray(0, 16);
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x80;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isUnknownArray(value: unknown): value is readonly unknown[] {
  return Array.isArray(value);
}

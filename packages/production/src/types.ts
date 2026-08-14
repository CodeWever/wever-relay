import type { AuthorityLevel, MemoryType, Provenance } from "../../core/src/types.js";

export interface ProductionEvidenceInput {
  key: string;
  storageUri: string;
  mediaType: string;
  contentSha256: string;
  byteLength?: number;
}

export interface ProductionMemoryInput {
  key: string;
  type: MemoryType;
  authority: AuthorityLevel;
  content: string;
  reasoning?: string;
  provenanceType: Provenance["sourceKind"];
  provenanceUri?: string;
  evidenceKeys?: readonly string[];
}

export interface ProductionSupersessionInput {
  supersededMemoryKey: string;
  supersedingMemoryKey: string;
  reason: string;
}

export interface ProductionHandoffInput {
  projectId: string;
  projectName: string;
  recordingActorName: string;
  receivingActorName: string;
  goal: string;
  idempotencyKey: string;
  evidence?: readonly ProductionEvidenceInput[];
  memories: readonly ProductionMemoryInput[];
  supersession?: ProductionSupersessionInput;
}

export interface PacketMemory {
  id: string;
  type: MemoryType;
  authority: AuthorityLevel;
  content: string;
  reasoning: string | null;
  contentSha256: string;
  provenanceType: Provenance["sourceKind"];
  provenanceUri: string | null;
  capturedAt: string;
}

export type DatabasePacketSection = "objective" | "constraints" | "decisions" | "failed_approaches" | "evidence" | "open_questions" | "next_authorized_action";

export interface PersistedPacketContent {
  objective: PacketMemory | null;
  constraints: readonly PacketMemory[];
  decisions: readonly PacketMemory[];
  failedApproaches: readonly PacketMemory[];
  evidence: readonly PacketMemory[];
  openQuestions: readonly PacketMemory[];
  nextAuthorizedAction: PacketMemory | null;
  citations: readonly { memoryId: string; section: DatabasePacketSection; ordinal: number }[];
}

export interface ProductionHandoffResult {
  projectId: string;
  requestId: string;
  packetId: string;
  acknowledgmentId: string;
  retrievedMemoryIds: readonly string[];
  packet: PersistedPacketContent;
  replayed: boolean;
}

export interface PreparedEvidence extends Omit<ProductionEvidenceInput, "byteLength"> {
  id: string;
  byteLength: number | null;
}

export interface PreparedMemory extends ProductionMemoryInput {
  id: string;
  contentSha256: string;
  evidenceIds: readonly string[];
  embedding: readonly number[];
}

export interface PreparedHandoff {
  input: ProductionHandoffInput;
  recordingActorId: string;
  receivingActorId: string;
  sessionId: string;
  requestId: string;
  packetId: string;
  acknowledgmentId: string;
  supersessionId: string | null;
  auditIds: {
    retrievalRequested: string;
    memoryRetrieved: string;
    packetCreated: string;
    packetAcknowledged: string;
  };
  evidence: readonly PreparedEvidence[];
  memories: readonly PreparedMemory[];
  goalEmbedding: readonly number[];
  embeddingModel: string;
}

export interface ProductionHandoffRepository {
  findCompleted(projectId: string, idempotencyKey: string, receivingActorId: string): Promise<ProductionHandoffResult | undefined>;
  persist(prepared: PreparedHandoff): Promise<ProductionHandoffResult>;
}

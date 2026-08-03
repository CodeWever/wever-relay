export const memoryTypes = [
  "objective",
  "decision",
  "constraint",
  "protected_asset",
  "evidence",
  "failed_approach",
  "open_question",
  "proposed_next_step",
  "authorized_next_step"
] as const;

export type MemoryType = (typeof memoryTypes)[number];
export type AuthorityLevel = "observation" | "proposal" | "approved" | "mandated";
export type ActorKind = "human" | "agent" | "system";

export interface Project { id: string; name: string; createdAt: string }
export interface Actor { id: string; projectId: string; name: string; kind: ActorKind }
export interface WorkSession { id: string; projectId: string; actorId: string; startedAt: string; endedAt?: string }

export interface Provenance {
  sourceKind: "human_instruction" | "agent_observation" | "tool_result" | "document";
  sourceUri?: string;
  capturedByActorId: string;
}

export interface EvidenceReference {
  id: string;
  projectId: string;
  uri: string;
  mediaType: string;
  sha256: string;
}

export interface MemoryRecord {
  id: string;
  projectId: string;
  sessionId: string;
  actorId: string;
  type: MemoryType;
  authority: AuthorityLevel;
  content: string;
  reasoning?: string;
  contentSha256: string;
  provenance: Provenance;
  evidenceReferenceIds: readonly string[];
  createdAt: string;
}

export interface Supersession {
  id: string;
  projectId: string;
  supersededMemoryId: string;
  supersedingMemoryId: string;
  actorId: string;
  reason: string;
  createdAt: string;
}

export interface ContinuationRequest { id: string; projectId: string; actorId: string; goal: string; createdAt: string }
export interface PacketCitation { memoryId: string; section: PacketSection }
export type PacketSection = "objective" | "constraints" | "decisions" | "failedApproaches" | "evidence" | "openQuestions" | "nextAuthorizedAction";

export interface ContinuationPacket {
  id: string;
  requestId: string;
  projectId: string;
  objective?: MemoryRecord;
  constraints: readonly MemoryRecord[];
  decisions: readonly MemoryRecord[];
  failedApproaches: readonly MemoryRecord[];
  evidence: readonly MemoryRecord[];
  openQuestions: readonly MemoryRecord[];
  nextAuthorizedAction?: MemoryRecord;
  citations: readonly PacketCitation[];
  createdAt: string;
}

export interface Acknowledgment { id: string; projectId: string; packetId: string; actorId: string; createdAt: string }
export type AuditEventType = "retrieval_requested" | "memory_retrieved" | "packet_created" | "packet_acknowledged";
export interface AuditEvent { id: string; projectId: string; actorId: string; type: AuditEventType; subjectId: string; details: Readonly<Record<string, unknown>>; createdAt: string }

export interface EmbeddingProvider { readonly name: string; readonly dimension: number; embed(text: string): Promise<readonly number[]> }
export interface EvidenceStorage { readonly name: string; put(projectId: string, bytes: Uint8Array, mediaType: string): Promise<EvidenceReference> }

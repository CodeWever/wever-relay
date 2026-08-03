import { createHash, randomUUID } from "node:crypto";
import type { Acknowledgment, Actor, AuditEvent, ContinuationPacket, ContinuationRequest, EvidenceReference, MemoryRecord, Project, Supersession, WorkSession } from "./types.js";

export interface RelayStore {
  projects: Project[];
  actors: Actor[];
  sessions: WorkSession[];
  memories: MemoryRecord[];
  supersessions: Supersession[];
  evidence: EvidenceReference[];
  requests: ContinuationRequest[];
  packets: ContinuationPacket[];
  acknowledgments: Acknowledgment[];
  audit: AuditEvent[];
  embeddings: Map<string, readonly number[]>;
}

export function createInMemoryStore(): RelayStore {
  return { projects: [], actors: [], sessions: [], memories: [], supersessions: [], evidence: [], requests: [], packets: [], acknowledgments: [], audit: [], embeddings: new Map() };
}

export const ids = { next: (): string => randomUUID() };
export const now = (): string => new Date().toISOString();
export const sha256 = (value: string | Uint8Array): string => createHash("sha256").update(value).digest("hex");

export function assertProjectScope(projectId: string, actualProjectId: string): void {
  if (projectId !== actualProjectId) throw new Error("Project scope violation");
}

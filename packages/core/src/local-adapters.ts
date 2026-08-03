import type { EmbeddingProvider, EvidenceReference, EvidenceStorage } from "./types.js";
import { ids, sha256 } from "./store.js";

export class DeterministicTestEmbeddingProvider implements EmbeddingProvider {
  readonly name = "LOCAL_TEST_ONLY_deterministic_hash";
  readonly dimension = 32;

  embed(text: string): Promise<readonly number[]> {
    const values = Array.from({ length: this.dimension }, () => 0);
    for (const token of text.toLowerCase().split(/\W+/).filter(Boolean)) {
      let hash = 2166136261;
      for (const char of token) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
      const index = Math.abs(hash) % this.dimension;
      values[index] = (values[index] ?? 0) + 1;
    }
    const norm = Math.hypot(...values) || 1;
    return Promise.resolve(values.map((value) => value / norm));
  }
}

export class InMemoryTestEvidenceStorage implements EvidenceStorage {
  readonly name = "LOCAL_TEST_ONLY_in_memory_evidence";
  readonly objects = new Map<string, Uint8Array>();

  put(projectId: string, bytes: Uint8Array, mediaType: string): Promise<EvidenceReference> {
    const digest = sha256(bytes);
    const id = ids.next();
    this.objects.set(`${projectId}/${digest}`, bytes);
    return Promise.resolve({ id, projectId, uri: `memory://${projectId}/${digest}`, mediaType, sha256: digest });
  }
}

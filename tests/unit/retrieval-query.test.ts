import { describe, expect, it } from "vitest";
import { ACTIVE_PROJECT_MEMORY_QUERY } from "../../packages/persistence-cockroach/src/retrieval.js";

describe("CockroachDB retrieval query boundary", () => {
  it("binds project scope, excludes superseded and proposed guidance, guards authority, and breaks ties", () => {
    expect(ACTIVE_PROJECT_MEMORY_QUERY).toContain("FROM memory_embeddings AS e");
    expect(ACTIVE_PROJECT_MEMORY_QUERY).toContain("m.project_id = $1::UUID");
    expect(ACTIVE_PROJECT_MEMORY_QUERY).toContain("e.project_id = $1::UUID");
    expect(ACTIVE_PROJECT_MEMORY_QUERY).toContain("s.id IS NULL");
    expect(ACTIVE_PROJECT_MEMORY_QUERY).toContain("m.type != 'proposed_next_step'");
    expect(ACTIVE_PROJECT_MEMORY_QUERY).toContain("m.authority IN ('approved', 'mandated')");
    expect(ACTIVE_PROJECT_MEMORY_QUERY).toContain("ORDER BY e.embedding <=> $2::VECTOR, m.captured_at DESC, m.id ASC");
  });
});

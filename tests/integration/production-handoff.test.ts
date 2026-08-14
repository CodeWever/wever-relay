import type { APIGatewayProxyEvent, Context } from "aws-lambda";
import { describe, expect, it } from "vitest";
import { createHandler } from "../../apps/api/src/handler.js";
import type { EmbeddingProvider } from "../../packages/core/src/types.js";
import { CockroachRelayRepository } from "../../packages/persistence-cockroach/src/handoff.js";
import type { SqlExecutor, TransactionalDatabase } from "../../packages/persistence-cockroach/src/database.js";
import type { ProductionHandoffInput } from "../../packages/production/src/types.js";
import { ProductionHandoffService } from "../../packages/production/src/workflow.js";

describe("production handoff vertical slice", () => {
  it("runs the Lambda path through persistence and project-scoped vector retrieval with safe mocks", async () => {
    const database = new RecordingDatabase();
    const service = new ProductionHandoffService(new CockroachRelayRepository(database), new FixedEmbeddingProvider());
    const handler = createHandler(() => Promise.resolve(service));
    const input = handoffInput();
    const event = {
      httpMethod: "POST",
      path: "/handoffs",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
      isBase64Encoded: false
    } as unknown as APIGatewayProxyEvent;
    const context = { callbackWaitsForEmptyEventLoop: true } as Context;

    const response = await handler(event, context);
    expect(response.statusCode).toBe(201);
    const result = JSON.parse(response.body ?? "") as { packet: { decisions: Array<{ content: string }>; nextAuthorizedAction: { authority: string }; citations: unknown[] }; retrievedMemoryIds: string[] };
    expect(result.packet.decisions.map(({ content }) => content)).toContain("Use the sunny west plot.");
    expect(result.packet.decisions.map(({ content }) => content)).not.toContain("Use the shaded east lot.");
    expect(result.packet.nextAuthorizedAction.authority).toBe("approved");
    expect(result.packet.citations.length).toBeGreaterThan(0);
    expect(result.retrievedMemoryIds.length).toBe(6);
    expect(context.callbackWaitsForEmptyEventLoop).toBe(false);

    const sql = database.queries.map(({ sql }) => sql).join("\n");
    for (const table of ["projects", "actors", "work_sessions", "evidence_references", "memory_records", "memory_embeddings", "memory_evidence", "memory_supersessions", "continuation_requests", "continuation_packets", "packet_citations", "packet_acknowledgments", "audit_events"]) {
      expect(sql).toContain(table);
    }
    const retrieval = database.queries.find(({ sql: statement }) => statement.includes("ORDER BY e.embedding <=> $2::VECTOR"));
    expect(retrieval?.sql).toContain("FROM memory_embeddings AS e");
    expect(retrieval?.sql).toContain("e.project_id = $1::UUID");
    expect(retrieval?.sql).toContain("m.project_id = $1::UUID");
    expect(retrieval?.parameters[0]).toBe(input.projectId);
    expect(String(retrieval?.parameters[1])).toMatch(/^\[[\d,.-]+\]$/);
    expect(database.queries.filter(({ sql: statement }) => statement.includes("INSERT INTO audit_events"))).toHaveLength(4);
  });
});

class FixedEmbeddingProvider implements EmbeddingProvider {
  readonly name = "amazon.titan-embed-text-v1";
  readonly dimension = 1536;
  embed(): Promise<readonly number[]> {
    return Promise.resolve(Array.from({ length: this.dimension }, (_, index) => index === 0 ? 1 : 0));
  }
}

interface RecordedQuery { sql: string; parameters: readonly unknown[] }

class RecordingDatabase implements TransactionalDatabase {
  readonly queries: RecordedQuery[] = [];
  private readonly memories: Array<Record<string, unknown>> = [];
  private readonly superseded = new Set<string>();

  transaction<T>(operation: (transaction: SqlExecutor) => Promise<T>): Promise<T> {
    return operation(this);
  }

  query<T>(sql: string, parameters: readonly unknown[] = []): Promise<readonly T[]> {
    this.queries.push({ sql, parameters });
    if (sql.includes("SELECT r.id AS request_id")) return Promise.resolve([]);
    if (sql.includes("INSERT INTO evidence_references") && sql.includes("RETURNING id")) return Promise.resolve([{ id: parameters[0] }] as T[]);
    if (sql.includes("INSERT INTO memory_records")) {
      this.memories.push({
        id: parameters[0], session_id: parameters[2], actor_id: parameters[3], type: parameters[4], authority: parameters[5],
        content: parameters[6], reasoning: parameters[7], content_sha256: parameters[8], provenance_type: parameters[9], provenance_uri: parameters[10],
        captured_at: "2026-08-14T00:00:00.000Z", cosine_distance: 0.1
      });
    }
    if (sql.includes("INSERT INTO memory_supersessions")) this.superseded.add(String(parameters[2]));
    if (sql.includes("ORDER BY e.embedding <=> $2::VECTOR")) {
      const active = this.memories.filter((memory) => !this.superseded.has(String(memory.id)) && memory.type !== "proposed_next_step");
      return Promise.resolve(active as T[]);
    }
    return Promise.resolve([]);
  }
}

function handoffInput(): ProductionHandoffInput {
  const provenanceType = "human_instruction" as const;
  return {
    projectId: "11111111-1111-4111-8111-111111111111",
    projectName: "Northstar Community Garden",
    recordingActorName: "Agent A",
    receivingActorName: "Agent B",
    goal: "Continue the permit-ready plan without repeating failed site choices.",
    idempotencyKey: "golden-path-2026-08-14",
    evidence: [{ key: "permit", storageUri: "https://evidence.invalid/permit", mediaType: "text/plain", contentSha256: "a".repeat(64), byteLength: 45 }],
    memories: [
      { key: "objective", type: "objective", authority: "mandated", content: "Prepare a permit-ready community garden proposal.", provenanceType },
      { key: "old-decision", type: "decision", authority: "approved", content: "Use the shaded east lot.", provenanceType },
      { key: "constraint", type: "constraint", authority: "mandated", content: "Do not disturb the protected oak trees.", provenanceType },
      { key: "failed", type: "failed_approach", authority: "observation", content: "The east lot receives too little sun.", provenanceType },
      { key: "evidence", type: "evidence", authority: "observation", content: "The permit office confirmed eligibility.", provenanceType, evidenceKeys: ["permit"] },
      { key: "action", type: "authorized_next_step", authority: "approved", content: "Draft the west-plot site plan.", provenanceType },
      { key: "new-decision", type: "decision", authority: "approved", content: "Use the sunny west plot.", provenanceType }
    ],
    supersession: { supersededMemoryKey: "old-decision", supersedingMemoryKey: "new-decision", reason: "Sun survey invalidated the east lot." }
  };
}

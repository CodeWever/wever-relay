import type { APIGatewayProxyEvent, Context } from "aws-lambda";
import { describe, expect, it } from "vitest";
import { createHandler } from "../../apps/api/src/handler.js";
import { buildDemoHandoffInput, DEMO_FIXED_PROJECT_ID, DEMO_HTML } from "../../apps/api/src/demo.js";
import type { EmbeddingProvider } from "../../packages/core/src/types.js";
import type { PreparedHandoff, ProductionHandoffInput, ProductionHandoffRepository, ProductionHandoffResult } from "../../packages/production/src/types.js";
import { ProductionHandoffService } from "../../packages/production/src/workflow.js";

describe("judge demo API", () => {
  it("returns safe same-origin HTML without an embedded credential or browser storage", async () => {
    let dependencyLoads = 0;
    const handler = createHandler(() => {
      dependencyLoads += 1;
      return Promise.reject(new Error("must not load"));
    });

    const response = await handler(apiEvent("GET", "/demo", null), context());

    expect(response.statusCode).toBe(200);
    expect(response.headers?.["content-type"]).toBe("text/html; charset=utf-8");
    expect(response.body).toBe(DEMO_HTML);
    expect(response.body).toContain("id=\"access-key\"");
    expect(response.body).toContain("credentials: \"omit\"");
    expect(response.body).toContain("fetch(\"demo/run\"");
    expect(response.body).not.toMatch(/id="access-key"[^>]*value=/);
    expect(response.body).not.toContain("localStorage");
    expect(response.body).not.toContain("sessionStorage");
    expect(response.body).not.toContain("document.cookie");
    expect(response.body).not.toContain("analytics");
    expect(dependencyLoads).toBe(0);
  });

  it("accepts boundary slots and maps every operation to the fixed scenario", async () => {
    const received: ProductionHandoffInput[] = [];
    const handler = createHandler(() => Promise.resolve({
      execute(input) {
        received.push(input);
        return Promise.resolve(result(false));
      }
    }));

    for (const slot of [1, 100]) {
      const response = await handler(demoEvent(JSON.stringify({ slot })), context());
      expect(response.statusCode).toBe(201);
    }

    expect(received).toHaveLength(2);
    expect(received.every(({ projectId }) => projectId === DEMO_FIXED_PROJECT_ID)).toBe(true);
    expect(received.map(({ idempotencyKey }) => idempotencyKey)).toEqual(["judge-demo-v1-slot-001", "judge-demo-v1-slot-100"]);
    expect(received.every(({ memories }) => memories.length === 7)).toBe(true);
  });

  it("exposes exactly 100 deterministic first-run identities in one fixed project", () => {
    const inputs = Array.from({ length: 100 }, (_, index) => buildDemoHandoffInput(index + 1));
    expect(new Set(inputs.map(({ idempotencyKey }) => idempotencyKey)).size).toBe(100);
    expect(inputs.every(({ projectId, memories }) => projectId === DEMO_FIXED_PROJECT_ID && memories.length === 7)).toBe(true);
  });

  it.each([0, 101, 1.5, "1", null])("rejects invalid slot %j", async (slot) => {
    let dependencyLoads = 0;
    const handler = rejectingLoaderHandler(() => { dependencyLoads += 1; });
    const response = await handler(demoEvent(JSON.stringify({ slot })), context());
    expect(response.statusCode).toBe(400);
    expect(dependencyLoads).toBe(0);
  });

  it("rejects missing slots, additional properties, arbitrary workflow fields, and non-JSON content", async () => {
    const bodies = [
      {},
      { slot: 1, extra: true },
      { slot: 1, projectId: "22222222-2222-4222-8222-222222222222" },
      { slot: 1, memories: [], goal: "caller text", authority: "mandated", evidence: [] }
    ];
    let dependencyLoads = 0;
    const handler = rejectingLoaderHandler(() => { dependencyLoads += 1; });

    for (const body of bodies) {
      const response = await handler(demoEvent(JSON.stringify(body)), context());
      expect(response.statusCode).toBe(400);
    }
    const wrongContentType = await handler(demoEvent(JSON.stringify({ slot: 1 }), "text/plain"), context());
    expect(wrongContentType.statusCode).toBe(400);
    const parameterizedContentType = await handler(demoEvent(JSON.stringify({ slot: 1 }), "application/json; charset=utf-8"), context());
    expect(parameterizedContentType.statusCode).toBe(400);
    expect(dependencyLoads).toBe(0);
  });

  it("rejects an oversized body before loading production dependencies", async () => {
    let dependencyLoads = 0;
    const handler = rejectingLoaderHandler(() => { dependencyLoads += 1; });
    const response = await handler(demoEvent(JSON.stringify({ slot: 1, padding: "x".repeat(256) })), context());
    expect(response.statusCode).toBe(400);
    expect(JSON.parse(response.body)).toEqual({ error: "Request body must not exceed 256 bytes" });
    expect(dependencyLoads).toBe(0);
  });

  it("replays a deterministic slot before requesting another embedding", async () => {
    const repository = new ReplayRepository();
    const embeddings = new CountingEmbeddingProvider();
    const service = new ProductionHandoffService(repository, embeddings);
    const handler = createHandler(() => Promise.resolve(service));
    const event = demoEvent(JSON.stringify({ slot: 24 }));

    const first = await handler(event, context());
    const callsAfterFirst = embeddings.calls;
    const replay = await handler(event, context());

    expect(first.statusCode).toBe(201);
    expect(replay.statusCode).toBe(200);
    expect(callsAfterFirst).toBe(8);
    expect(embeddings.calls).toBe(callsAfterFirst);
    expect(repository.persistCalls).toBe(1);
    expect(repository.projectIds.every((projectId) => projectId === DEMO_FIXED_PROJECT_ID)).toBe(true);
    expect(JSON.parse(replay.body)).toMatchObject({ slot: 24, fixedProjectId: DEMO_FIXED_PROJECT_ID, replayed: true });
  });

  it("returns 400 for oversized combined memory input before persistence or embedding", async () => {
    const input = buildDemoHandoffInput(1);
    const overflowCases: ReadonlyArray<{ label: string; content: string }> = [
      { label: "characters", content: "x".repeat(4_000) },
      { label: "UTF-8 bytes", content: "€".repeat(2_670) }
    ];
    for (const { label, content } of overflowCases) {
      const repository = new ReplayRepository();
      const embeddings = new CountingEmbeddingProvider();
      const service = new ProductionHandoffService(repository, embeddings);
      const handler = createHandler(() => Promise.resolve(service));
      const oversized: ProductionHandoffInput = {
        ...input,
        idempotencyKey: `production-over-limit-${label}`,
        memories: input.memories.map((memory, index) => index === 0 ? { ...memory, content } : memory)
      };

      const response = await handler(apiEvent("POST", "/handoffs", JSON.stringify(oversized)), context());
      expect(response.statusCode).toBe(400);
      const errorResponse = JSON.parse(response.body) as { error: string };
      expect(errorResponse.error).toContain("combined type, content, and reasoning");
      expect(embeddings.calls).toBe(0);
      expect(repository.projectIds).toHaveLength(0);
    }
  });
});

function rejectingLoaderHandler(onLoad: () => void) {
  return createHandler(() => {
    onLoad();
    return Promise.reject(new Error("must not load"));
  });
}

function demoEvent(body: string, contentType = "application/json"): APIGatewayProxyEvent {
  return apiEvent("POST", "/demo/run", body, contentType);
}

function apiEvent(method: string, path: string, body: string | null, contentType = "application/json"): APIGatewayProxyEvent {
  return {
    httpMethod: method,
    path,
    headers: { "content-type": contentType },
    body,
    isBase64Encoded: false
  } as unknown as APIGatewayProxyEvent;
}

function context(): Context {
  return { callbackWaitsForEmptyEventLoop: true } as Context;
}

class CountingEmbeddingProvider implements EmbeddingProvider {
  readonly name = "amazon.titan-embed-text-v1";
  readonly dimension = 1536;
  calls = 0;
  embed(): Promise<readonly number[]> {
    this.calls += 1;
    return Promise.resolve(Array.from({ length: this.dimension }, (_, index) => index === 0 ? 1 : 0));
  }
}

class ReplayRepository implements ProductionHandoffRepository {
  persistCalls = 0;
  readonly projectIds: string[] = [];
  private completed: ProductionHandoffResult | undefined;

  findCompleted(projectId: string): Promise<ProductionHandoffResult | undefined> {
    this.projectIds.push(projectId);
    return Promise.resolve(this.completed === undefined ? undefined : { ...this.completed, replayed: true });
  }

  persist(prepared: PreparedHandoff): Promise<ProductionHandoffResult> {
    this.persistCalls += 1;
    this.projectIds.push(prepared.input.projectId);
    this.completed = result(false, prepared);
    return Promise.resolve(this.completed);
  }
}

function result(replayed: boolean, prepared?: PreparedHandoff): ProductionHandoffResult {
  return {
    projectId: prepared?.input.projectId ?? DEMO_FIXED_PROJECT_ID,
    requestId: prepared?.requestId ?? "33333333-3333-4333-8333-333333333333",
    packetId: prepared?.packetId ?? "44444444-4444-4444-8444-444444444444",
    acknowledgmentId: prepared?.acknowledgmentId ?? "55555555-5555-4555-8555-555555555555",
    retrievedMemoryIds: prepared?.memories.map(({ id }) => id) ?? [],
    packet: {
      objective: null,
      constraints: [],
      decisions: [],
      failedApproaches: [],
      evidence: [],
      openQuestions: [],
      nextAuthorizedAction: null,
      citations: []
    },
    replayed
  };
}

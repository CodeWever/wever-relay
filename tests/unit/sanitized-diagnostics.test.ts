import type { APIGatewayProxyEvent, Context } from "aws-lambda";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createHandler, type HandoffWorkflow } from "../../apps/api/src/handler.js";
import { buildProductionWorkflow } from "../../apps/api/src/runtime.js";
import type { EmbeddingProvider } from "../../packages/core/src/types.js";
import type { SqlExecutor, TransactionalDatabase } from "../../packages/persistence-cockroach/src/database.js";
import { CockroachRelayRepository } from "../../packages/persistence-cockroach/src/handoff.js";
import { workflowStages, type WorkflowStage } from "../../packages/production/src/diagnostics.js";
import type { ProductionHandoffRepository, ProductionHandoffResult } from "../../packages/production/src/types.js";
import { ProductionHandoffService } from "../../packages/production/src/workflow.js";

const allowedDiagnosticKeys = new Set([
  "stage",
  "errorName",
  "serviceCode",
  "awsHttpStatus",
  "awsRequestId",
  "sqlState",
  "severity",
  "schema",
  "table",
  "constraint"
]);

afterEach(() => {
  vi.restoreAllMocks();
});

describe("sanitized workflow diagnostics", () => {
  it("uses a closed stage vocabulary", () => {
    expect(workflowStages).toEqual([
      "runtime_configuration",
      "ssm_parameter_load",
      "database_initialization",
      "completed_handoff_lookup",
      "embedding_batch",
      "transaction_begin",
      "identity_persistence",
      "evidence_persistence",
      "memory_persistence",
      "embedding_persistence",
      "relationship_persistence",
      "request_persistence",
      "semantic_retrieval",
      "packet_persistence",
      "acknowledgment_persistence",
      "workflow_finalization",
      "response_construction"
    ]);
  });

  it.each([
    "ssm_parameter_load",
    "completed_handoff_lookup",
    "embedding_batch",
    "identity_persistence",
    "semantic_retrieval",
    "packet_persistence",
    "response_construction"
  ] satisfies WorkflowStage[])("reports %s without leaking synthetic sensitive fields", async (stage) => {
    const sensitive = sensitiveValues();
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const response = await handlerForFault(stage, syntheticError(stage, sensitive))(demoEvent(), context());

    expect(response.statusCode).toBe(500);
    expect(JSON.parse(response.body)).toEqual({ error: "The handoff could not be completed" });
    expect(log).toHaveBeenCalledTimes(1);
    const diagnostic = log.mock.calls[0]?.[1] as Record<string, unknown>;
    expect(diagnostic.stage).toBe(stage);
    expect(Object.keys(diagnostic).every((key) => allowedDiagnosticKeys.has(key))).toBe(true);
    if (stage === "ssm_parameter_load" || stage === "embedding_batch") {
      expect(diagnostic).toMatchObject({
        errorName: "AccessDeniedException",
        serviceCode: "AccessDeniedException",
        awsHttpStatus: 403,
        awsRequestId: "sanitized-request-id"
      });
    } else {
      expect(diagnostic).toMatchObject({
        errorName: "error",
        sqlState: "42501",
        severity: "ERROR",
        schema: "public"
      });
    }
    const serialized = JSON.stringify({ diagnostic, response: response.body });
    for (const forbidden of sensitive) expect(serialized).not.toContain(forbidden);
  });

  it("omits unsafe values even when they occupy allowlisted source fields", async () => {
    const secret = ["postgresql", "://runtime-user:fake-password@db.invalid/wever_relay"].join("");
    const error = new Error(secret);
    Object.assign(error, {
      name: secret,
      code: secret,
      severity: secret,
      schema: secret,
      table: secret,
      constraint: secret,
      $metadata: { requestId: secret }
    });
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);

    const response = await handlerForFault("completed_handoff_lookup", error)(demoEvent(), context());

    expect(response.statusCode).toBe(500);
    expect(log.mock.calls[0]?.[1]).toEqual({ stage: "completed_handoff_lookup" });
    expect(JSON.stringify({ log: log.mock.calls, body: response.body })).not.toContain(secret);
  });
});

function handlerForFault(stage: WorkflowStage, error: Error) {
  if (stage === "ssm_parameter_load") {
    return createHandler(() => buildProductionWorkflow({
      environment: {
        AWS_REGION: "us-west-2",
        DATABASE_URL_PARAMETER_NAME: "/wever-relay/database-url",
        RETRIEVAL_LIMIT: "20"
      },
      loadParameter: () => Promise.reject(error)
    }));
  }
  if (stage === "completed_handoff_lookup") {
    return createHandler(() => Promise.resolve(new ProductionHandoffService(new FaultRepository(error), new FixedEmbeddingProvider())));
  }
  if (stage === "embedding_batch") {
    return createHandler(() => Promise.resolve(new ProductionHandoffService(new EmptyRepository(), new FailingEmbeddingProvider(error))));
  }
  if (stage === "response_construction") {
    return createHandler(() => Promise.resolve(successfulWorkflow()), () => { throw error; });
  }
  const match = stage === "identity_persistence"
    ? "INSERT INTO projects"
    : stage === "semantic_retrieval"
      ? "ORDER BY e.embedding <=> $2::VECTOR"
      : "INSERT INTO continuation_packets";
  const database = new FaultDatabase(match, error);
  return createHandler(() => Promise.resolve(new ProductionHandoffService(new CockroachRelayRepository(database), new FixedEmbeddingProvider())));
}

function syntheticError(stage: WorkflowStage, sensitive: readonly string[]): Error {
  const error = new Error(sensitive.join(" | "));
  Object.assign(error, {
    name: stage === "ssm_parameter_load" || stage === "embedding_batch" ? "AccessDeniedException" : "error",
    code: stage === "ssm_parameter_load" || stage === "embedding_batch" ? "AccessDeniedException" : "42501",
    severity: "ERROR",
    schema: "public",
    table: stage === "packet_persistence" ? "continuation_packets" : "projects",
    constraint: "sanitized_constraint",
    stack: sensitive[1],
    sql: sensitive[2],
    parameters: sensitive,
    headers: { authorization: sensitive[3] },
    password: sensitive[4],
    arbitrary: { secret: sensitive[5] },
    $metadata: stage === "ssm_parameter_load" || stage === "embedding_batch"
      ? { httpStatusCode: 403, requestId: "sanitized-request-id", secret: sensitive[0] }
      : undefined
  });
  return error;
}

function sensitiveValues(): string[] {
  return [
    ["postgresql", "://runtime-user:", "fake-password", "@db.invalid:26257/wever_relay"].join(""),
    ["synthetic", "-stack-trace-with-secret"].join(""),
    ["SELECT * FROM private_table WHERE token = '", "hidden-value'"].join(""),
    ["Bearer ", "fake-private-token"].join(""),
    ["fake", "-database-password"].join(""),
    ["AKIA", "0000000000000000"].join("")
  ];
}

class FixedEmbeddingProvider implements EmbeddingProvider {
  readonly name = "amazon.titan-embed-text-v1";
  readonly dimension = 1536;
  embed(): Promise<readonly number[]> {
    return Promise.resolve(Array.from({ length: this.dimension }, (_, index) => index === 0 ? 1 : 0));
  }
}

class FailingEmbeddingProvider implements EmbeddingProvider {
  readonly name = "amazon.titan-embed-text-v1";
  readonly dimension = 1536;
  constructor(private readonly error: Error) {}
  embed(): Promise<readonly number[]> {
    return Promise.reject(this.error);
  }
}

class FaultRepository implements ProductionHandoffRepository {
  constructor(private readonly error: Error) {}
  findCompleted(): Promise<ProductionHandoffResult | undefined> {
    return Promise.reject(this.error);
  }
  persist(): Promise<ProductionHandoffResult> {
    throw new Error("persist must not run");
  }
}

class EmptyRepository implements ProductionHandoffRepository {
  findCompleted(): Promise<ProductionHandoffResult | undefined> {
    return Promise.resolve(undefined);
  }
  persist(): Promise<ProductionHandoffResult> {
    throw new Error("persist must not run");
  }
}

class FaultDatabase implements TransactionalDatabase {
  constructor(private readonly failureMatch: string, private readonly error: Error) {}

  transaction<T>(operation: (transaction: SqlExecutor) => Promise<T>): Promise<T> {
    return operation(this);
  }

  query<T>(sql: string, parameters: readonly unknown[] = []): Promise<readonly T[]> {
    if (sql.includes(this.failureMatch)) return Promise.reject(this.error);
    if (sql.includes("SELECT r.id AS request_id")) return Promise.resolve([]);
    if (sql.includes("INSERT INTO evidence_references") && sql.includes("RETURNING id")) {
      return Promise.resolve([{ id: parameters[0] }] as T[]);
    }
    return Promise.resolve([]);
  }
}

function successfulWorkflow(): HandoffWorkflow {
  return { execute: () => Promise.resolve(successfulResult()) };
}

function successfulResult(): ProductionHandoffResult {
  return {
    projectId: "11111111-1111-4111-8111-111111111111",
    requestId: "67ca3e4c-48e2-892c-b5e2-5c48279f706a",
    packetId: "dd2c3307-c5d1-8289-a436-b27b45cc93e2",
    acknowledgmentId: "2f497e5a-75b5-803b-acaf-2725b0c7476b",
    retrievedMemoryIds: [],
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
    replayed: false
  };
}

function demoEvent(): APIGatewayProxyEvent {
  return {
    httpMethod: "POST",
    path: "/demo/run",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ slot: 1 }),
    isBase64Encoded: false
  } as unknown as APIGatewayProxyEvent;
}

function context(): Context {
  return { callbackWaitsForEmptyEventLoop: true } as Context;
}

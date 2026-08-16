export const workflowStages = [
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
] as const;

export type WorkflowStage = typeof workflowStages[number];

export interface SanitizedWorkflowDiagnostic {
  stage: WorkflowStage;
  errorName?: string;
  serviceCode?: string;
  awsHttpStatus?: number;
  awsRequestId?: string;
  sqlState?: string;
  severity?: string;
  schema?: string;
  table?: string;
  constraint?: string;
}

export class WorkflowStageError extends Error {
  readonly stage: WorkflowStage;
  private readonly originalError: unknown;

  constructor(stage: WorkflowStage, originalError: unknown) {
    super("Workflow stage failed");
    this.name = "WorkflowStageError";
    this.stage = stage;
    Object.defineProperty(this, "originalError", {
      configurable: false,
      enumerable: false,
      value: originalError,
      writable: false
    });
  }

  unwrap(): unknown {
    return this.originalError;
  }
}

export async function atWorkflowStage<T>(stage: WorkflowStage, operation: () => T | Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof WorkflowStageError) throw error;
    throw new WorkflowStageError(stage, error);
  }
}

export function unwrapWorkflowError(error: unknown): unknown {
  return error instanceof WorkflowStageError ? error.unwrap() : error;
}

export function sanitizeWorkflowError(error: unknown, fallbackStage: WorkflowStage): SanitizedWorkflowDiagnostic {
  const stage = error instanceof WorkflowStageError ? error.stage : fallbackStage;
  const source = unwrapWorkflowError(error);
  const diagnostic: SanitizedWorkflowDiagnostic = { stage };
  if (!isRecord(source)) return diagnostic;

  assignSafeString(diagnostic, "errorName", source.name, /^[A-Za-z][A-Za-z0-9_.-]{0,127}$/);
  const code = safeString(source.code, /^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/)
    ?? safeString(source.Code, /^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/);
  const metadata = isRecord(source.$metadata) ? source.$metadata : undefined;
  if (code !== undefined && isSqlState(code)) diagnostic.sqlState = code;
  if (metadata !== undefined) {
    const serviceCode = code !== undefined && !isSqlState(code)
      ? code
      : safeString(source.name, /^[A-Za-z][A-Za-z0-9_.-]{0,127}$/);
    assignSafeString(diagnostic, "serviceCode", serviceCode, /^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/);
    assignHttpStatus(diagnostic, metadata.httpStatusCode);
    assignSafeString(diagnostic, "awsRequestId", metadata.requestId, /^[A-Za-z0-9][A-Za-z0-9-]{0,127}$/);
  } else if (code !== undefined && !isSqlState(code)) {
    diagnostic.serviceCode = code;
  }
  assignSafeString(diagnostic, "severity", source.severity, /^[A-Z][A-Z0-9_]{0,31}$/);
  assignSafeString(diagnostic, "schema", source.schema, /^[A-Za-z_][A-Za-z0-9_$]{0,127}$/);
  assignSafeString(diagnostic, "table", source.table, /^[A-Za-z_][A-Za-z0-9_$]{0,127}$/);
  assignSafeString(diagnostic, "constraint", source.constraint, /^[A-Za-z_][A-Za-z0-9_$]{0,127}$/);
  return diagnostic;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function safeString(value: unknown, pattern: RegExp): string | undefined {
  return typeof value === "string" && pattern.test(value) ? value : undefined;
}

function isSqlState(value: string): boolean {
  return /^[0-9A-Z]{5}$/.test(value);
}

function assignSafeString<Key extends keyof SanitizedWorkflowDiagnostic>(
  target: SanitizedWorkflowDiagnostic,
  key: Key,
  value: unknown,
  pattern: RegExp
): void {
  const normalized = safeString(value, pattern);
  if (normalized !== undefined) Object.assign(target, { [key]: normalized });
}

function assignHttpStatus(target: SanitizedWorkflowDiagnostic, value: unknown): void {
  if (typeof value === "number" && Number.isInteger(value) && value >= 100 && value <= 599) {
    target.awsHttpStatus = value;
  }
}

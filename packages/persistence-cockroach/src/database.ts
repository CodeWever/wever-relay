import type { Pool, PoolClient } from "pg";
import { atWorkflowStage, unwrapWorkflowError } from "../../production/src/diagnostics.js";

export interface SqlExecutor {
  query<T>(sql: string, parameters?: readonly unknown[]): Promise<readonly T[]>;
}

export interface TransactionalDatabase extends SqlExecutor {
  transaction<T>(operation: (transaction: SqlExecutor) => Promise<T>): Promise<T>;
}

export interface CockroachTransactionOptions {
  maxAttempts?: number;
  baseDelayMs?: number;
  sleep?: (milliseconds: number) => Promise<void>;
}

export class CockroachDatabase implements TransactionalDatabase {
  constructor(private readonly pool: Pool, private readonly options: CockroachTransactionOptions = {}) {}

  async query<T>(sql: string, parameters: readonly unknown[] = []): Promise<readonly T[]> {
    const result = await this.pool.query(sql, [...parameters]);
    return result.rows as readonly T[];
  }

  async transaction<T>(operation: (transaction: SqlExecutor) => Promise<T>): Promise<T> {
    const client = await atWorkflowStage("transaction_begin", () => this.pool.connect());
    try {
      return await runCockroachTransaction(new PgClientExecutor(client), operation, this.options);
    } finally {
      client.release();
    }
  }
}

export async function runCockroachTransaction<T>(
  client: SqlExecutor,
  operation: (transaction: SqlExecutor) => Promise<T>,
  options: CockroachTransactionOptions = {}
): Promise<T> {
  const maxAttempts = options.maxAttempts ?? 5;
  const baseDelayMs = options.baseDelayMs ?? 25;
  const sleep = options.sleep ?? ((milliseconds: number) => new Promise<void>((resolve) => setTimeout(resolve, milliseconds)));
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1) throw new Error("maxAttempts must be a positive integer");

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    await atWorkflowStage("transaction_begin", () => client.query("BEGIN"));
    try {
      const result = await operation(client);
      await atWorkflowStage("workflow_finalization", () => client.query("COMMIT"));
      return result;
    } catch (error) {
      await rollbackQuietly(client);
      if (!isRetryableTransactionError(error) || attempt === maxAttempts) throw error;
      await sleep(baseDelayMs * 2 ** (attempt - 1));
    }
  }
  throw new Error("CockroachDB transaction retry loop exhausted unexpectedly");
}

export function isRetryableTransactionError(error: unknown): boolean {
  const source = unwrapWorkflowError(error);
  return typeof source === "object" && source !== null && "code" in source && source.code === "40001";
}

async function rollbackQuietly(client: SqlExecutor): Promise<void> {
  try {
    await client.query("ROLLBACK");
  } catch {
    // Preserve the original transaction error.
  }
}

class PgClientExecutor implements SqlExecutor {
  constructor(private readonly client: PoolClient) {}

  async query<T>(sql: string, parameters: readonly unknown[] = []): Promise<readonly T[]> {
    const result = await this.client.query(sql, [...parameters]);
    return result.rows as readonly T[];
  }
}

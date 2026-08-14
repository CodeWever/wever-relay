import { describe, expect, it } from "vitest";
import { runCockroachTransaction, type SqlExecutor } from "../../packages/persistence-cockroach/src/database.js";

describe("CockroachDB transaction handling", () => {
  it("retries the complete transaction after SQLSTATE 40001", async () => {
    const statements: string[] = [];
    const delays: number[] = [];
    let operationAttempts = 0;
    const client: SqlExecutor = {
      query: <T>(sql: string) => {
        statements.push(sql);
        return Promise.resolve([] as T[]);
      }
    };

    const result = await runCockroachTransaction(client, () => {
      operationAttempts += 1;
      if (operationAttempts === 1) return Promise.reject(Object.assign(new Error("restart transaction"), { code: "40001" }));
      return Promise.resolve("committed");
    }, { maxAttempts: 3, baseDelayMs: 1, sleep: (milliseconds) => { delays.push(milliseconds); return Promise.resolve(); } });

    expect(result).toBe("committed");
    expect(operationAttempts).toBe(2);
    expect(statements).toEqual(["BEGIN", "ROLLBACK", "BEGIN", "COMMIT"]);
    expect(delays).toEqual([1]);
  });
});

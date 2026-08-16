import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

describe("CockroachDB runtime privilege contract", () => {
  it("derives every SQL requirement and accepts only the reviewed grant set", () => {
    const output = execFileSync(process.execPath, ["scripts/validate-runtime-grants.mjs"], { encoding: "utf8" });
    expect(output).toContain("13 INSERT targets");
    expect(output).toContain("13 ON CONFLICT targets");
    expect(output).toContain("2 UPDATE targets");
    expect(output).toContain("0 DELETE targets");
    expect(output).toContain("7 SELECT sources");
    expect(output).toContain("7 Relay enums");
  });

  it("rejects a future upsert without matching SELECT authority", () => {
    const fixture = mkdtempSync(join(tmpdir(), "wever-relay-grants-"));
    try {
      mkdirSync(join(fixture, "migrations"), { recursive: true });
      mkdirSync(join(fixture, "packages/persistence-cockroach/src"), { recursive: true });
      cpSync("migrations/0001_domain.sql", join(fixture, "migrations/0001_domain.sql"));
      cpSync("migrations/0003_runtime_grants.sql", join(fixture, "migrations/0003_runtime_grants.sql"));
      cpSync("packages/persistence-cockroach/src", join(fixture, "packages/persistence-cockroach/src"), { recursive: true });
      const handoffPath = join(fixture, "packages/persistence-cockroach/src/handoff.ts");
      const handoff = readFileSync(handoffPath, "utf8");
      writeFileSync(handoffPath, `${handoff}\nconst futureUpsert = \`INSERT INTO future_records (id) VALUES ($1) ON CONFLICT (id) DO NOTHING\`;\n`);

      expect(() => execFileSync(process.execPath, ["scripts/validate-runtime-grants.mjs", fixture], {
        encoding: "utf8",
        stdio: "pipe"
      })).toThrow(/ON CONFLICT target future_records requires SELECT ON TABLE future_records/);
    } finally {
      rmSync(fixture, { recursive: true, force: true });
    }
  });
});

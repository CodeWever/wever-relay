import { readFileSync } from "node:fs";
import { validateRuntimeGrantContract } from "./runtime-grant-contract.mjs";

const files = [
  "migrations/0001_domain.sql",
  "migrations/0002_vector_index.sql",
  "migrations/0003_runtime_grants.sql",
  "migrations/operator/enable_vector_index.sql"
];
const failures = [];

for (const file of files) {
  const source = readFileSync(file, "utf8");
  const sql = source.replaceAll(/--.*$/gm, "").trim();
  if (!sql.endsWith(";")) failures.push(`${file}: final statement is not terminated`);
  if (/\b(?:DROP|TRUNCATE)\s+(?:DATABASE|SCHEMA|TABLE)\b/i.test(sql)) failures.push(`${file}: destructive DDL found`);
  if (/\bCREATE\s+DATABASE\b/i.test(sql)) failures.push(`${file}: database creation found`);
  if (/\b(?:PASSWORD|CONNECTION\s+STRING|DATABASE_URL)\b/i.test(sql)) failures.push(`${file}: credential-shaped SQL found`);
}

const domain = readFileSync(files[0], "utf8").replaceAll(/--.*$/gm, "");
if (/\b(?:BEGIN|COMMIT)\s*;/i.test(domain)) failures.push(`${files[0]}: explicit DDL transaction found`);
if (!/\bUSE\s+wever_relay\s*;/i.test(domain)) failures.push(`${files[0]}: selected database guard missing`);
if (!/VECTOR\(1536\)\s+NOT NULL/i.test(domain)) failures.push(`${files[0]}: production vector dimension invariant missing`);

const vector = readFileSync(files[1], "utf8").replaceAll(/--.*$/gm, "");
if (!/CREATE\s+VECTOR\s+INDEX[\s\S]+\(project_id,\s*embedding\s+vector_cosine_ops\)/i.test(vector)) failures.push(`${files[1]}: project-prefixed cosine vector index missing`);

const grants = readFileSync(files[2], "utf8").replaceAll(/--.*$/gm, "");
if (/\bCREATE\s+(?:USER|ROLE)\b/i.test(grants)) failures.push(`${files[2]}: identity creation must remain separate`);
if (/\bGRANT\s+(?:ALL|CREATE|DELETE|DROP)\b/i.test(grants)) failures.push(`${files[2]}: overbroad or destructive runtime grant found`);
if (!/\bTO\s+wever_relay_app\b/i.test(grants)) failures.push(`${files[2]}: runtime grantee missing`);
failures.push(...validateRuntimeGrantContract().failures.map((failure) => `${files[2]}: ${failure}`));

if (failures.length > 0) {
  console.error(failures.join("\n"));
  process.exit(1);
}

console.log(`Static migration safety checks passed for ${files.length} SQL files. No CockroachDB parser was used.`);

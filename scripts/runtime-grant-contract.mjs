import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";

const expectedGrants = new Map([
  ["CONNECT:DATABASE", ["wever_relay"]],
  ["USAGE:SCHEMA", ["public"]],
  ["USAGE:TYPE", ["actor_kind", "audit_event_type", "authority_level", "continuation_status", "memory_type", "packet_section", "provenance_kind"]],
  ["INSERT:TABLE", ["actors", "audit_events", "continuation_packets", "continuation_requests", "evidence_references", "memory_embeddings", "memory_evidence", "memory_records", "memory_supersessions", "packet_acknowledgments", "packet_citations", "projects", "work_sessions"]],
  ["SELECT:TABLE", ["actors", "audit_events", "continuation_packets", "continuation_requests", "evidence_references", "memory_embeddings", "memory_evidence", "memory_records", "memory_supersessions", "packet_acknowledgments", "packet_citations", "projects", "work_sessions"]],
  ["UPDATE:TABLE", ["continuation_requests", "work_sessions"]]
]);

export function validateRuntimeGrantContract(root = process.cwd()) {
  const migrationPath = resolve(root, "migrations/0003_runtime_grants.sql");
  const schemaPath = resolve(root, "migrations/0001_domain.sql");
  const runtimePaths = listTypeScriptFiles(resolve(root, "packages/persistence-cockroach/src"));
  const migration = stripComments(readFileSync(migrationPath, "utf8"));
  const schema = stripComments(readFileSync(schemaPath, "utf8"));
  const statements = runtimePaths.flatMap((path) => extractSqlLiterals(readFileSync(path, "utf8")));
  const grants = parseGrants(migration);
  const inserts = new Set();
  const upserts = new Set();
  const updates = new Set();
  const deletes = new Set();
  const selects = new Set();
  const failures = [];

  for (const statement of statements) {
    const forbiddenOperation = /\b(CREATE|ALTER|DROP|TRUNCATE|GRANT|REVOKE)\b/i.exec(statement)?.[1];
    if (forbiddenOperation !== undefined) failures.push(`Runtime SQL contains forbidden ${forbiddenOperation.toUpperCase()} authority`);
    const insert = /\bINSERT\s+INTO\s+([a-z_][a-z0-9_]*)/i.exec(statement)?.[1]?.toLowerCase();
    if (insert !== undefined) {
      inserts.add(insert);
      if (/\bON\s+CONFLICT\b/i.test(statement)) upserts.add(insert);
    }
    const update = /\bUPDATE\s+([a-z_][a-z0-9_]*)/i.exec(statement)?.[1]?.toLowerCase();
    if (update !== undefined) updates.add(update);
    const deleted = /\bDELETE\s+FROM\s+([a-z_][a-z0-9_]*)/i.exec(statement)?.[1]?.toLowerCase();
    if (deleted !== undefined) deletes.add(deleted);
    if (/\bSELECT\b/i.test(statement)) {
      for (const source of statement.matchAll(/\b(?:FROM|JOIN)\s+([a-z_][a-z0-9_]*)/gi)) {
        const table = source[1]?.toLowerCase();
        if (table !== undefined) selects.add(table);
      }
    }
  }

  requireGrant(failures, grants, "CONNECT:DATABASE", "wever_relay", "database connection");
  requireGrant(failures, grants, "USAGE:SCHEMA", "public", "schema resolution");
  for (const table of inserts) requireGrant(failures, grants, "INSERT:TABLE", table, `INSERT target ${table}`);
  for (const table of upserts) requireGrant(failures, grants, "SELECT:TABLE", table, `ON CONFLICT target ${table}`);
  for (const table of updates) {
    requireGrant(failures, grants, "UPDATE:TABLE", table, `UPDATE target ${table}`);
    requireGrant(failures, grants, "SELECT:TABLE", table, `UPDATE target ${table}`);
  }
  for (const table of deletes) requireGrant(failures, grants, "DELETE:TABLE", table, `DELETE target ${table}`);
  for (const table of selects) requireGrant(failures, grants, "SELECT:TABLE", table, `SELECT source ${table}`);

  const enums = new Set([...schema.matchAll(/\bCREATE\s+TYPE(?:\s+IF\s+NOT\s+EXISTS)?\s+([a-z_][a-z0-9_]*)\s+AS\s+ENUM\b/gi)]
    .map((match) => match[1]?.toLowerCase()).filter(Boolean));
  for (const type of enums) requireGrant(failures, grants, "USAGE:TYPE", type, `Relay enum ${type}`);

  for (const [key, expected] of expectedGrants) {
    const actual = [...(grants.get(key) ?? new Set())].sort();
    const wanted = [...expected].sort();
    if (JSON.stringify(actual) !== JSON.stringify(wanted)) {
      failures.push(`${key} grants differ: expected [${wanted.join(", ")}], found [${actual.join(", ")}]`);
    }
  }
  for (const key of grants.keys()) if (!expectedGrants.has(key)) failures.push(`Unexpected runtime grant class: ${key}`);

  return {
    failures,
    matrix: {
      insertTargets: [...inserts].sort(),
      onConflictTargets: [...upserts].sort(),
      updateTargets: [...updates].sort(),
      deleteTargets: [...deletes].sort(),
      selectSources: [...selects].sort(),
      enumTypes: [...enums].sort()
    }
  };
}

function stripComments(source) {
  return source.replaceAll(/--.*$/gm, "");
}

function listTypeScriptFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return listTypeScriptFiles(path);
    return entry.isFile() && entry.name.endsWith(".ts") ? [path] : [];
  });
}

function extractSqlLiterals(source) {
  const literals = [];
  for (const match of source.matchAll(/`([\s\S]*?)`|"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)'/g)) {
    const value = match[1] ?? match[2] ?? match[3] ?? "";
    if (/\b(?:SELECT|INSERT|UPDATE|DELETE|CREATE|ALTER|DROP|TRUNCATE|GRANT|REVOKE)\b/i.test(value)) literals.push(value);
  }
  return literals;
}

function parseGrants(source) {
  const result = new Map();
  const statements = source.match(/\bGRANT\b[\s\S]*?;/gi) ?? [];
  for (const statement of statements) {
    const match = /^GRANT\s+(CONNECT|USAGE|INSERT|SELECT|UPDATE)\s+ON\s+(DATABASE|SCHEMA|TYPE|TABLE)\s+([\s\S]*?)\s+TO\s+wever_relay_app\s*;$/i.exec(statement.trim());
    if (match === null) {
      const entries = result.get("UNSUPPORTED:GRANT") ?? new Set();
      entries.add(statement.replaceAll(/\s+/g, " ").trim());
      result.set("UNSUPPORTED:GRANT", entries);
      continue;
    }
    const privilege = match[1]?.toUpperCase();
    const objectKind = match[2]?.toUpperCase();
    if (privilege === undefined || objectKind === undefined) continue;
    const key = `${privilege}:${objectKind}`;
    const objects = (match[3] ?? "").split(",").map((value) => value.trim().toLowerCase()).filter(Boolean);
    const entries = result.get(key) ?? new Set();
    for (const object of objects) entries.add(object);
    result.set(key, entries);
  }
  return result;
}

function requireGrant(failures, grants, key, object, purpose) {
  if (!grants.get(key)?.has(object)) failures.push(`${purpose} requires ${key.replace(":", " ON ")} ${object}`);
}

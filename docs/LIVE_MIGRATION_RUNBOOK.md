# Live migration runbook

Status: updated August 15, 2026. CockroachDB v26.2.5 contains the verified schema and Distributed Vector Index. The runtime identity has the earlier reviewed data grants, but the first live slot confirmed that five `ON CONFLICT` targets lack required `SELECT`. The repaired `0003_runtime_grants.sql` and the additive live repair in `RUNTIME_DIAGNOSTICS_AND_GRANT_REPAIR.md` remain unapplied and require separate authorization.

Never paste a password, token, or connection string into this document, a terminal command, shell history, evidence capture, or Git. Use an approved authenticated CockroachDB Cloud session. Stop on any unexpected result.

## 1. Read-only server and database preflight

Using the authorized migration identity, run only:

```sql
SELECT current_database(), current_user;
SHOW TABLES FROM wever_relay;
SHOW TYPES;
SHOW CLUSTER SETTING feature.vector_index.enabled;
SHOW search_path;
```

Expected before first application: database `wever_relay`, an approved migration identity, no Relay tables or views, no conflicting Relay enum types, vector setting `true`, and `public` available in the search path. If any Relay object exists, stop. `IF NOT EXISTS` checks names only and must not be used to accept schema drift.

## 2. Exact server-version confirmation

```sql
SELECT version();
```

Record the exact result. Compare that version's official documentation with every item under "Version-dependent verification" below. Do not infer compatibility from the stable documentation alias or from TypeScript tests.

## 3. Migration-file integrity and hash confirmation

From a clean checkout at the approved commit, run locally:

```sh
shasum -a 256 migrations/0001_domain.sql migrations/0002_vector_index.sql migrations/0003_runtime_grants.sql migrations/operator/enable_vector_index.sql
git status --short
git remote -v
```

Expected SHA-256 values:

- `migrations/0001_domain.sql`: `c8ceeb3df3c7a2accbe6ac0f93c7465d7564202970d4ac430552fdf327021c67`
- `migrations/0002_vector_index.sql`: `eb0357539672b92bba26dd79c2795f62143d2fd53d1d16a02729cf2fc20da148`
- `migrations/0003_runtime_grants.sql`: `2e46b7d359c59aaf6dfe000f9160f1c3d6d3f40c313416ef3ee1a77fa913456a`
- `migrations/operator/enable_vector_index.sql`: `66ce27624821408c284e2d76d90bba027264a3db7c052966621e734bae89120b`

All hashes must match, Git status must be clean, and no remote is required for application. A mismatch is a stop condition.

## 4. Ordinary schema application

Apply `migrations/0001_domain.sql` to `wever_relay` with supported CockroachDB tooling from the approved authenticated session. The file selects `wever_relay` and the `public` search path itself.

Do not wrap the file in `BEGIN` and `COMMIT`. CockroachDB documents that schema changes generally execute as individual implicit transactions and do not have full atomicity inside a multi-statement explicit transaction. Configure the tool to stop on the first error. Record each completed statement because a later failure can leave an intentional partial schema.

This phase creates no database and contains no drop or truncate operation.

## 5. Ordinary schema verification

Before applying the vector index, inspect:

```sql
SHOW TABLES FROM wever_relay;
SHOW TYPES;
SHOW CREATE ALL TABLES;
SHOW INDEXES FROM memory_records;
SHOW INDEXES FROM memory_supersessions;
SHOW INDEXES FROM continuation_requests;
SHOW INDEXES FROM packet_citations;
SHOW INDEXES FROM packet_acknowledgments;
SHOW INDEXES FROM audit_events;
SHOW CREATE VIEW memory_record_state;
```

Compare names, columns, enum values, defaults, checks, composite foreign keys, unique constraints, and ordinary indexes with `0001_domain.sql`. Confirm that all tables are empty. Do not proceed on a difference.

## 6. Vector-index application

Confirm again:

```sql
SHOW CLUSTER SETTING feature.vector_index.enabled;
SELECT count(*) FROM memory_embeddings;
```

The setting must be `true` and the table should be empty. The operator contingency file must not be run when the setting is already true. If the setting is false, stop for separate authorization. If `memory_embeddings` is nonempty, stop and review the documented `sql_safe_updates` and write-blocking implications rather than disabling safety controls casually.

Apply only `migrations/0002_vector_index.sql`, as its own implicit transaction.

## 7. Vector-index verification

```sql
SHOW INDEXES FROM memory_embeddings;
WITH x AS (SHOW JOBS) SELECT job_id, job_type, status, description, error
  FROM x WHERE job_type = 'SCHEMA CHANGE' ORDER BY created DESC;
```

Confirm `memory_embeddings_project_cosine_idx`, prefix column `project_id`, vector column `embedding`, and successful schema-change job completion. This verifies creation metadata only, not query use or retrieval quality.

## 8. Restricted runtime-identity creation

An authorized CockroachDB operator creates the LOGIN identity `wever_relay_app` through a secure, version-appropriate process. Do not reuse `root`. Do not grant `admin`, `CREATEDB`, `CREATEROLE`, `CREATELOGIN`, schema `CREATE`, cluster-setting, or ownership privileges. Provision and transmit authentication material outside SQL files, command history, Git, logs, and evidence.

Stop if the exact server version or CockroachDB Cloud plan changes the supported identity workflow.

## 9. Least-privilege grants

For a fresh installation, apply `migrations/0003_runtime_grants.sql` after identity creation. It grants database connection, public-schema and enum usage, `INSERT` and `SELECT` on all thirteen conflict-handled insert targets, and `UPDATE` on only `work_sessions` and `continuation_requests`. For the existing live identity, apply only the five-table additive repair after separate approval. It grants no view access, delete, DDL, role management, cluster setting, system privilege, administration, or grant option. Run the discrepancy-only verification query in `RUNTIME_DIAGNOSTICS_AND_GRANT_REPAIR.md` and require zero rows.

Verify:

```sql
SHOW GRANTS ON DATABASE wever_relay FOR wever_relay_app;
SHOW GRANTS ON SCHEMA public FOR wever_relay_app;
SHOW GRANTS ON TYPE actor_kind, memory_type, authority_level, provenance_kind,
  continuation_status, audit_event_type, packet_section FOR wever_relay_app;
SHOW GRANTS ON TABLE wever_relay.public.* FOR wever_relay_app;
SHOW GRANTS ON ROLE FOR wever_relay_app;
```

Confirm there is no admin membership and no `CREATE`, `DROP`, `DELETE`, or grant option. Depending on the exact cluster setting and version, `wever_relay_app` could inherit public-schema `CREATE` from the built-in `public` role even after its direct privilege is revoked. If `SHOW GRANTS ... FOR wever_relay_app` still reports inherited `CREATE`, stop. Do not revoke a privilege from the shared `public` role without a separate impact review and authorization.

## 10. Live project-isolation and supersession tests

Use sanitized fixtures and a data transaction that ends with `ROLLBACK`:

1. Insert two projects, one actor and session per project, active and superseded memory in project A, and unrelated memory in project B.
2. Attempt each cross-project actor, session, memory-evidence, supersession, request, packet citation, and acknowledgment relationship. Every attempt must fail with a foreign-key violation.
3. Query `memory_record_state` for project A and confirm the old record is `superseded`, its replacement is `active`, and both remain auditable.
4. Attempt an `authorized_next_step` with proposal authority. The check constraint must reject it.
5. Attempt two `next_authorized_action` citations for one packet. The unique partial index must reject the second.
6. Repeat a continuation request idempotency key in one project. The unique constraint must reject the duplicate while allowing the same key in the other project.
7. Roll back all fixtures and confirm the tables are empty.

Also attempt a supersession cycle. The database rejects self-links and a second outgoing supersession from one record, while the application service performs the graph-cycle check. A direct SQL cycle involving two otherwise unused records is not expressible as a simple CockroachDB check constraint, so the runtime test must confirm the service rejects it before insertion.

Do not weaken a constraint to make a test pass. Capture only redacted IDs and outcomes.

## 11. Retrieval and `EXPLAIN` verification

After separately authorized sanitized fixture insertion with real 1536-dimension embeddings, run `EXPLAIN` and then the parameterized query from `packages/persistence-cockroach/src/retrieval.ts` through its intended driver.

Confirm all of the following:

- Both memory and embedding predicates bind the same project UUID.
- The query excludes superseded records and proposed next steps.
- Authorized next steps are limited to approved or mandated authority.
- Ordering uses cosine distance, then capture time descending, then memory UUID ascending.
- The plan names `memory_embeddings_project_cosine_idx` and shows an exact project prefix span.
- No memory from the second project appears.

The join and anti-join query shape might affect index selection. Do not claim index use until this `EXPLAIN` succeeds on the exact live server version. If it does not use the vector index, stop and revise the query based on the observed plan rather than forcing an index blindly.

## 12. Evidence capture

Capture the exact server version, migration commit, four SQL hashes, redacted preflight results, `SHOW CREATE` output, types, indexes, grants, schema-change job status, constraint-test outcomes, `EXPLAIN`, and final row counts. Store evidence only in an approved sensitive location. Do not capture credentials, connection details, raw private evidence, or unrelated cluster metadata.

Label manually reported facts, independently observed facts, and inferred conclusions separately.

## 13. Stop and rollback guidance for a partial failure

Stop immediately on an error. Record the last confirmed successful statement, SQLSTATE, schema-change job status, and current `SHOW TABLES`, `SHOW TYPES`, `SHOW CREATE`, and `SHOW INDEXES` results. Disconnect the runtime identity if its grants are suspect.

There is no universal transaction rollback for this migration. CockroachDB schema changes can commit individually, and canceling a client does not necessarily cancel a schema-change job. Do not run an improvised drop script. Because the first application targets an empty database, an authorized operator may later choose either a reviewed forward repair or an explicitly approved teardown of only confirmed Relay objects. That decision must account for any data written after partial application and the live schema-change job state.

## Version-dependent verification

The following remain unverified until the exact live server version is known and the SQL is executed in a separately authorized session:

- `CREATE TYPE`, `CREATE VIEW`, enum comparisons, and multi-target `GRANT` syntax on that exact version
- `VECTOR(1536)`, `vector_cosine_ops`, and the `<=>` operator on that exact version
- project-prefixed vector index creation and query-plan selection with the join and anti-join shape
- unique partial-index predicate behavior on `packet_section`
- schema-change job behavior and whether any additional Cloud plan restriction applies
- runtime LOGIN identity creation and authentication workflow

## Official documentation consulted

- [Online schema changes](https://www.cockroachlabs.com/docs/stable/online-schema-changes)
- [Transactions and BEGIN](https://www.cockroachlabs.com/docs/stable/begin-transaction)
- [VECTOR data type](https://www.cockroachlabs.com/docs/stable/vector)
- [Vector indexes](https://www.cockroachlabs.com/docs/stable/vector-indexes)
- [Partial indexes](https://www.cockroachlabs.com/docs/stable/partial-indexes)
- [CREATE TYPE](https://www.cockroachlabs.com/docs/stable/create-type)
- [CREATE VIEW](https://www.cockroachlabs.com/docs/stable/create-view)
- [Foreign keys](https://www.cockroachlabs.com/docs/stable/foreign-key)
- [UUID](https://www.cockroachlabs.com/docs/stable/uuid)
- [GRANT](https://www.cockroachlabs.com/docs/stable/grant)
- [SHOW GRANTS](https://www.cockroachlabs.com/docs/stable/show-grants)
- [CREATE ROLE](https://www.cockroachlabs.com/docs/stable/create-role)
- [CockroachDB Cloud access management](https://www.cockroachlabs.com/docs/cockroachcloud/managing-access)

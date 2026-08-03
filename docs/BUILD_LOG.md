# Build log

## August 2, 2026

- Confirmed the current root as `/Users/dwpsych/Documents/GitHub/Wever Relay`.
- Confirmed the directory was empty, was not inside an existing Git repository, and had no Git remote or history. No other local repository was inspected.
- Verified current official contest rules, Managed MCP guidance, and vector index guidance.
- Initialized a local Git repository and created a clean local-only baseline commit.
- Created a TypeScript foundation with deterministic local adapters, an append-only memory service, project isolation, explicit authority, supersession, retrieval, packet citations, acknowledgment, and audit events.
- Created unit and local integration tests plus an executable sample handoff unrelated to Wever Labs.
- Added CockroachDB SQL migrations without executing them. The vector cluster setting is isolated as an operator-only file.
- Added an undeployed AWS SAM template and an unattached proposed deployer policy.
- Added a restrained static UI scaffold that explains the handoff flow without presenting fake controls.
- Added documentation and a secret-pattern scanner.

## Truthful verification boundary

Local domain behavior can be verified after dependencies are installed. No CockroachDB connection, SQL migration, vector index, Managed MCP session, AWS Lambda, S3 bucket, API Gateway, CloudWatch resource, IAM change, deployment, remote repository, or public demo was created or tested during this foundation work.

The deterministic embedding adapter and in-memory evidence adapter are local test implementations only. They are labeled `LOCAL_TEST_ONLY` in output. The Lambda handler intentionally returns `501` until real persistence is connected.

## Local verification result

Final foundation run:

- Unit and local integration tests: 2 files passed, 3 tests passed.
- Type check: passed with strict TypeScript settings.
- Lint: passed with type-aware ESLint rules.
- Production TypeScript build: passed.
- Secret-pattern scan: passed across 35 repository files.
- Local demonstration command: passed and printed a cited packet, acknowledgment, and complete four-event audit trail.
- Dependency audit at installation: 0 vulnerabilities reported.
- JSON parse checks: package and IAM policy templates passed.
- Whitespace error check: passed.
- Git remote check: no remote configured.

SQL migrations and the SAM template were reviewed as source artifacts only. They were not executed against CockroachDB, validated by a live cluster, packaged by SAM, or deployed to AWS.

## Official references consulted

- [Devpost official rules](https://cockroachdb-ai.devpost.com/rules)
- [Managed MCP documentation](https://www.cockroachlabs.com/docs/cockroachcloud/connect-to-the-cockroachdb-cloud-mcp-server)
- [Vector index documentation](https://www.cockroachlabs.com/docs/stable/vector-indexes)

## August 2, 2026 live-migration review

Scope: credential-free review and preparation only. The review inspected every file under `migrations/`, the CockroachDB retrieval query, README, architecture, data model, security model, AWS plan, Managed MCP plan, and this build log. Public official CockroachDB documentation was consulted read-only. No connection to CockroachDB, AWS, GitHub, Managed MCP, or another local repository occurred.

David reported, but Codex did not independently verify, that `wever_relay` was empty, the inspected SQL identity was `root`, and `feature.vector_index.enabled` was `true`.

### Issues and corrections

- Critical: `0001_domain.sql` wrapped many schema changes in one explicit transaction. Current CockroachDB documentation states that schema changes generally lack full atomicity in multi-statement explicit transactions. Removed `BEGIN` and `COMMIT`, added database and search-path guards, and documented individual implicit transactions and partial-failure handling.
- High: packet rows stored only a hash and could not distinguish persisted packet content from cited memories. Added `packet_content JSONB`, a constrained packet-section enum, and at-most-one authorized-action citation enforcement.
- High: no runtime-grant phase existed. Added `0003_runtime_grants.sql`, without identity creation or credentials, and separated migration authority from the planned `wever_relay_app` data privileges.
- Medium: the retrieval query had no explicit authority guard, admitted proposed next steps, and lacked deterministic tie-breaking. Added those filters and stable ordering, plus a unit test.
- Medium: direct project-wide memory recency, memory-hash lookup, citation reverse lookup, and audit chronology indexes were missing. Added query-backed indexes without duplicating unique-constraint indexes.
- Medium: continuation requests lacked a stable project-scoped idempotency key. Added the key and unique constraint.
- Medium: the domain service permitted supersession cycles. Added duplicate-outgoing and graph-cycle checks plus a unit test. The runbook records that recursive cycle integrity remains an application invariant because a simple database check cannot express it.
- Medium: a runtime identity might inherit public-schema creation depending on live settings. Added defensive direct revokes and a mandatory inherited-grant stop check.
- Low: the vector operator file did not reflect the reported enabled setting. Its comments now mark the `SET CLUSTER SETTING` statement as a contingency that must be skipped when the read-only preflight returns `true`.

### Local checks

- Static migration safety validator passed four SQL files and confirmed no destructive DDL, database creation, explicit DDL transaction, credential-shaped SQL, overbroad runtime grant, or missing vector invariant. It is not a CockroachDB parser.
- CockroachDB, `sqlfluff`, `pg_format`, and `psql` were not installed, so no Cockroach-aware local parse or execution was available.
- Unit and integration suite passed after adding retrieval and cycle tests.
- Strict type checking, ESLint, and production build passed.
- Ruby YAML syntax parsing passed for the SAM template.
- JSON parsing passed for package files and the IAM policy template.

### Unverified boundary

Exact live server version compatibility, DDL execution, composite constraints, multi-target grants, LOGIN identity workflow, vector-index creation, query-plan selection, vector retrieval, and schema-change job behavior remain unverified. The join and anti-join retrieval shape must pass live `EXPLAIN` before index use is claimed.

No live database object, user, role, grant, cluster setting, AWS resource, credential, GitHub resource, remote, or external account was created, modified, or deleted.

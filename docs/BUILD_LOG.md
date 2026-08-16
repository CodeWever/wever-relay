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

## August 14, 2026 production vertical slice

Scope: local implementation and credential-free verification only. The operator supplied the verified live checkpoint for CockroachDB v26.2.5, the ordinary schema, and the Distributed Vector Index. Codex did not connect to CockroachDB, AWS, Managed MCP, GitHub, or any other external service, and did not change the verified live migration.

Implemented the narrow production path from the IAM-authenticated Lambda handler through strict request validation, Amazon Titan Embeddings G1, CockroachDB persistence, project-prefixed cosine retrieval, packet construction and citations, acknowledgment, and four audit events. The PostgreSQL-wire adapter restarts full transactions for CockroachDB SQLSTATE `40001` errors. External calls are dependency-injected so the existing in-memory tests remain unchanged.

The local verification result was:

- Test suite: 6 files passed, 9 tests passed.
- Strict TypeScript type check: passed.
- ESLint: passed.
- TypeScript production build: passed.
- Bundled Lambda ZIP: passed, containing one root-level `handler.mjs` export.
- Static migration safety validation: passed for four SQL files. No CockroachDB parser was used.
- Secret scan: passed across 52 files in the isolated source copy.
- Dependency audit: 0 vulnerabilities after updating the vulnerable transitive `nanoid` lockfile entry.
- Infrastructure source parse: four IAM JSON files and SAM YAML syntax passed.
- Fresh install: `npm ci --offline` installed 201 packages in a disposable copy with no Git metadata, then the complete verification command passed.
- Reviewed schema hashes remained `c8ceeb3df3c7a2accbe6ac0f93c7465d7564202970d4ac430552fdf327021c67` for `0001_domain.sql` and `eb0357539672b92bba26dd79c2795f62143d2fd53d1d16a02729cf2fc20da148` for `0002_vector_index.sql`.
- Proposed runtime-grants hash became `098a8cc064d6fc4085a127adec5e9d3b46f95fbd5ac443f9f4b7e013cc8c87b0` after narrowing reads to the exact runtime query set. It was not executed.

The Lambda artifact uses direct ZIP upload so the proposed deployment creates no S3 resource. The AWS policies, secret boundary, region, estimated cost, ordered resource mutations, and rollback sequence are documented but unapplied.

### Unverified production boundary

No real Lambda, Bedrock invocation, CockroachDB driver session, vector query plan, API URL, or Managed MCP call was exercised. The SAM CLI is not installed, so semantic SAM validation was not run. The API uses IAM authentication but does not yet bind an authenticated caller to the supplied project ID, so any first deployment must remain restricted to one approved operator and sanitized projects. Submission readiness still requires a real Lambda-to-Bedrock-to-CockroachDB golden path, live Distributed Vector Index plan evidence, visible read-only Managed MCP verification, and a functioning demo URL.

## August 14, 2026 submission demo hardening

Scope: final local hardening from commit `7088b1c8421cfd8b3818e3f15f53e633bdd677d7`. No CockroachDB identity or grant, SSM parameter, AWS resource, Bedrock invocation, Managed MCP connection, Git remote, publication action, or other external system was created or changed.

Implemented the same-Lambda `GET /demo` browser page and `POST /demo/run` route. The run route accepts only exact `application/json`, a body no larger than 256 bytes, and one integer slot from 1 through 100. Every slot maps server-side to the same fixed sanitized project and seven-memory scenario with one deterministic idempotency key. The page keeps the supplied metering key only in memory and sends it in the header. It has no cookie, browser storage, query parameter, logging, analytics, or embedded credential path.

Production `POST /handoffs` remains under the SAM API's default `AWS_IAM` authorizer. The judge run route overrides authorization to `NONE` and requires an API key for metering only. The local review mirror now declares Lambda reserved concurrency 2 and a usage plan with rate 2 requests per second, burst 2, and quota 300 per month.

Added a 4,000-character and 8,000-UTF-8-byte input bound before Bedrock. Production validation measures combined memory type, content, and reasoning, and it validates the goal separately. The provider repeats the bound and still requires exactly 1,536 finite output values. Overflow returns 400 before repository or embedding work and is never truncated.

Split the deployment policy into temporary collection-create bootstrap and exact-ID steady state. Removed `lambda:TagResource`, added only get, put, and delete function concurrency operations, and narrowed Lambda, log, role, API, API-key, and usage-plan resources. The runtime role did not broaden.

### Local verification evidence

- Complete suite: 8 test files and 24 tests passed.
- Strict TypeScript type check, type-aware ESLint, production build, local simulation, migration validator, and secret scanner passed.
- Migration hashes remained `c8ceeb3df3c7a2accbe6ac0f93c7465d7564202970d4ac430552fdf327021c67`, `eb0357539672b92bba26dd79c2795f62143d2fd53d1d16a02729cf2fc20da148`, and `098a8cc064d6fc4085a127adec5e9d3b46f95fbd5ac443f9f4b7e013cc8c87b0` for `0001`, `0002`, and `0003` respectively.
- All five IAM JSON files parsed. The SAM YAML parsed and route, authorizer, usage-plan, quota, and concurrency invariants passed automated tests. SAM CLI semantic transformation was unavailable and was not represented as completed.
- Network-backed `npm audit --audit-level=low` reported 0 vulnerabilities.
- A disposable copy without Git metadata, `node_modules`, build output, or Lambda artifacts completed offline `npm ci` with 201 packages and then passed `npm run verify` in full.
- The direct-upload ZIP contains only root-level `handler.mjs`. ZIP size is 318,971 bytes and SHA-256 is `3f8dceecb5e7b6012280a077078e2533a75dacbb2f46d2c4cda71527ff787405`.
- Lambda handler export inspection, IAM JSON parsing, SAM YAML syntax parsing, whitespace checks, and secret scanning passed.

### Remaining live boundary

The fixed demo and cloud controls are source definitions only. Controlled cutover still requires the approved runtime identity and grants with no inherited `CREATE`, the SSM SecureString, Titan availability, bootstrap and steady-state IAM review, direct-ZIP deployment, clean-client browser proof, first-run and replay evidence, exact live vector plan, and separate single-cluster read-only Managed MCP verification. The API Gateway quota is best effort and no absolute dollar ceiling is claimed.

## August 15, 2026 reduced-account containment fallback

Scope: implement and verify the approved fallback after AWS reported an applied Lambda account concurrency quota of 10, rejected reserved concurrency 2 because all 10 units must remain unreserved, and rejected a Service Quotas request for 12 before creating a request record. Existing idle AWS resources were not rolled back or changed during this local phase.

Added an explicit two-mode infrastructure contract. Standard mode still requires reserved concurrency 2 with API Gateway rate 2, burst 2, and quota 300 per month. Reduced-account fallback is permitted only when the live account concurrency quota equals exactly 10. It omits positive function reserved concurrency and requires rate 1, burst 1, and quota 250 per month. The SAM review mirror contains an exact-quota rule and conditionally omits the concurrency property. `infra/deployment-modes.json` records the same values for direct review and automated tests.

The security, architecture, deployment, contest, README, and local-status records now state that fallback can permit as many as 10 concurrent executions, API Gateway controls are best effort, and fallback is weaker than reserved concurrency 2. Fixed inputs, fixed project scope, 100 deterministic slots, completed replay before Bedrock, and concurrency-zero emergency disable remain compensating controls. Concurrent first attempts and failed transactions can still add limited work, so the demo must be disabled immediately after judging.

Local verification evidence:

- Complete suite: 8 test files and 24 tests passed.
- The infrastructure test proves the exact fallback quota precondition, no positive fallback reservation, rate 1, burst 1, quota 250, unchanged `AWS_IAM` production route, public `GET /demo`, API-key-metered `POST /demo/run`, and standard reserved concurrency 2.
- Strict TypeScript type check, type-aware ESLint, production build, local simulation, migration validator, and secret scanner passed.
- All infrastructure JSON files parsed, SAM YAML syntax parsed, the Lambda bundle exported `handler`, and the ZIP contained only root-level `handler.mjs`.
- Network-backed `npm audit --audit-level=low` reported 0 vulnerabilities.
- A disposable copy without Git metadata, dependencies, build output, coverage, or Lambda artifacts installed 201 packages with `npm ci --offline` and passed `npm run verify` in full.
- `git diff --check` passed. No credential, secret value, API key, database URL, external invocation, API Gateway resource, or other AWS mutation was introduced during the checkpoint.

Live resumption remains gated on exact account and region identity, applied account concurrency still equal to 10, no positive function reservation, exact role, policy, log group, Lambda configuration and code hash, and absence of API Gateway, API-key, and usage-plan collisions. If account concurrency has changed to at least 12, standard mode and reserved concurrency 2 replace fallback. Any other difference is a stop condition.

## August 15, 2026 sanitized diagnostics and runtime-grant repair

Scope: local repair from commit `dff85694108f3d4fd289d1d8150b931a5e76f663`. Lambda remained disabled according to the operator-supplied reserved-concurrency-zero checkpoint. No AWS, CockroachDB, Bedrock, SSM, API Gateway, IAM, Managed MCP, GitHub, credential, or judge-key operation occurred. The only network access was the required read-only npm advisory lookup.

Added a closed seventeen-stage diagnostic vocabulary and stage wrappers at the runtime, embedding, transaction, persistence, retrieval, and response boundaries. The handler reconstructs a log object from exactly ten allowed keys and preserves the generic public 500. Diagnostic string values must also match bounded safe formats. The original exception, message, stack, SQL, parameters, bodies, headers, credentials, URLs, application content, vectors, and arbitrary enumerable fields are not serialized.

Repaired `0003_runtime_grants.sql` by adding `SELECT` to exactly the five previously omitted `ON CONFLICT` targets: `projects`, `actors`, `memory_evidence`, `packet_citations`, and `audit_events`. The resulting exact contract is `CONNECT` on one database, schema `USAGE`, enum `USAGE` on seven types, `INSERT` and `SELECT` on thirteen tables, and `UPDATE` on two tables. It contains no `DELETE`, DDL, role management, cluster setting, system, administrative, or grant-option authority. A source-derived validator recursively scans the CockroachDB adapter, checks every insert, conflict target, update, delete, explicit select, and enum, rejects unsupported grants and runtime DDL, and includes a mutation test proving a future ungranted upsert fails.

Local verification evidence:

- Complete suite: 11 test files and 37 tests passed. This includes seven required stage fault injections, unsafe allowlist-value rejection, transaction retry coverage, infrastructure assertions, production workflow integration, and the pure-ESM regression and import tests.
- Strict TypeScript type checking, type-aware ESLint, TypeScript build, Lambda bundle build, migration validation, exact grant validation, and secret scan passed. The secret scan covered 67 repository files.
- The package validator imported the fresh ESM bundle in an empty environment, confirmed the handler export, exercised safe `GET /demo`, found no credential-shaped value, and proved the ZIP contains only the byte-identical root-level `handler.mjs`.
- Full and production-only network-backed npm audits each reported zero vulnerabilities.
- SAM YAML syntax and all infrastructure JSON parsed. Automated infrastructure tests passed. SAM CLI semantic validation remained unavailable and is not represented as completed.
- A disposable copy with no Git metadata, dependencies, build output, coverage, or Lambda artifact completed `npm ci --offline` with 201 packages and then passed `npm run verify` in full.
- The generated bundle and ZIP contain none of the synthetic forbidden diagnostic values used by the redaction tests.
- `0001_domain.sql` remains `c8ceeb3df3c7a2accbe6ac0f93c7465d7564202970d4ac430552fdf327021c67`; `0002_vector_index.sql` remains `eb0357539672b92bba26dd79c2795f62143d2fd53d1d16a02729cf2fc20da148`; repaired `0003_runtime_grants.sql` is `2e46b7d359c59aaf6dfe000f9160f1c3d6d3f40c313416ef3ee1a77fa913456a`.
- The local replacement ZIP is 320,049 bytes, SHA-256 `7eceb0f7b21b72f1e80f6e332b285c7e136bc6c1ceaa4758cfe7deb7bb18169a`, and AWS CodeSha256 `fs6w97IbcvHoD24zKyhcfhNrxsHOqkdYz+fet7sYFpo=`. It differs from the deployed `K8UED78cIAmBCFRpOjiOXysqz1gOffrVQydpE0xk++E=`.

The additive grant, slot-state inspection, catalog verification, artifact upload, re-enablement, invocation, and retry remain unexecuted. Their dependency order and stop conditions are in `RUNTIME_DIAGNOSTICS_AND_GRANT_REPAIR.md`.

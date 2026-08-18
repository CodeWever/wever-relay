# Sanitized production proof

Checkpoint date: August 16, 2026

This document records sanitized evidence from the controlled Wever Relay production golden path. It contains no API-key value, database credential, connection URL, SSM value, request header, embedding, stack trace, or secret-bearing log content.

## Frozen implementation

- Repository commit: `daef3984e3753f375d077cd16a6582b1c7ce677c`
- Lambda CodeSha256: `fs6w97IbcvHoD24zKyhcfhNrxsHOqkdYz+fet7sYFpo=`
- AWS region: `us-west-2`
- Fixed sanitized project: `11111111-1111-4111-8111-111111111111`

## Controlled first use

- HTTP status: `201 Created`
- `replayed`: `false`
- Elapsed time: `2.606063` seconds
- Response SHA-256: `7e6615750425e320259135603afb6add90879f9fa5728ac79186798fe4812dc3`
- API Gateway request ID: `97fa8d33-a2d7-4333-8ba7-75ea23b2c2d4`
- API Gateway execution ID: `CNA4uGmZPHcEmTQ=`

The first-use response returned the fixed project, a cited continuation packet, six active memory citations, the excluded superseded decision, an approved next action, an acknowledgment, and four application audit events.

## Exact idempotent replay

- HTTP status: `200 OK`
- `replayed`: `true`
- Elapsed time: `2.157736` seconds
- Started: `2026-08-16T16:23:17.971Z`
- Completed: `2026-08-16T16:23:20.139Z`
- Response SHA-256: `e12f8f38e72a6c90541d99b9cf00cd7fc84fdce81a4c4709f8e81fea0d1cd7d9`
- API Gateway request ID: `9c3be488-bf1f-416c-add0-4c1f0249f6f8`
- API Gateway execution ID: `CNCOgEt8vHcEudw=`
- Lambda request ID: `f8e6d91e-0808-4720-994a-a5f30b75c650`

No automatic retry was enabled. No additional replay was sent after this authorized replay.

## Deterministic identifiers

- Continuation request: `67ca3e4c-48e2-892c-b5e2-5c48279f706a`
- Continuation packet: `dd2c3307-c5d1-8289-a436-b27b45cc93e2`
- Acknowledgment: `2f497e5a-75b5-803b-acaf-2725b0c7476b`
- Work session: `b5a404e3-20f1-8800-8c8c-fdf01e1ad04a`
- Evidence reference: `1e8ef662-1588-8e33-bcb4-38fdc565a721`
- Supersession: `80be37f3-ae91-8b6c-a0bf-dee7422308a5`

The fixed project, request, packet, acknowledgment, six citation memory IDs, active-memory IDs, and application audit subjects in the replay matched the first-use response.

## Read-only database verification

The reviewed deterministic count query ran as an authorized administrator in the selected `wever_relay` database after Lambda containment was restored. Every expected count matched:

| Table | Expected | Actual |
|---|---:|---:|
| projects | 1 | 1 |
| actors | 2 | 2 |
| work_sessions | 1 | 1 |
| evidence_references | 1 | 1 |
| memory_records | 7 | 7 |
| memory_evidence | 1 | 1 |
| memory_supersessions | 1 | 1 |
| memory_embeddings | 7 | 7 |
| continuation_requests | 1 | 1 |
| continuation_packets | 1 | 1 |
| packet_citations | 6 | 6 |
| packet_acknowledgments | 1 | 1 |
| audit_events | 4 | 4 |

These counts, deterministic identifiers, idempotency key, and database constraints establish one workflow with no duplicate packet, acknowledgment, memory, citation, embedding, supersession, or audit record from the replay.

## Isolation and containment

- The endpoint accepted only `{"slot":1}`. It did not accept a caller-supplied project ID.
- The response fixed the project to `11111111-1111-4111-8111-111111111111`.
- The database verification predicates bound every inspected object to that project.
- Superseded memory remained stored for audit but was absent from active memory and packet citations.
- The judge API key was held only in process memory and cleared immediately after the request.
- Lambda reserved concurrency was restored and independently verified at exactly `0` before database inspection.
- No password, SSM parameter, Lambda code, schema, grant, IAM, API Gateway, usage plan, repository, or documentation change occurred during the replay.
- The replay returned the existing completed workflow and did not create duplicate application data.

## Managed MCP checkpoint

An authenticated, single-cluster CockroachDB Cloud Managed MCP connection independently reverified the fixed project through OAuth `mcp:read` access. All 13 deterministic counts matched, the packet and acknowledgment existed, all six citations referenced active memory, the superseded memory was excluded, four audit events matched, deterministic identifiers matched, and no duplicate workflow rows were found.

Live schema metadata confirmed `memory_embeddings_project_cosine_idx` on the project-prefixed `VECTOR(1536)` embedding column with `vector_cosine_ops`. A sanitized read-only `explain_query` preserved the project, supersession, authority, ordering, and limit requirements, but selected ordinary indexes rather than the Distributed Vector Index. The conservative conclusion is `VECTOR INDEX EXISTS, QUERY-PLAN USAGE NOT PROVEN`.

See [Managed MCP and vector-index proof](MANAGED_MCP_AND_VECTOR_INDEX_PROOF.md) for the tool allowlist, complete count table, integrity checks, sanitized plan, and safety record.

## Current availability

The reduced-account judge runtime was activated on August 17, 2026 after a guarded preflight confirmed the AWS account, Lambda code hash, account concurrency ceiling of `10`, enabled API key metadata, and usage-plan controls of rate `1`, burst `1`, and `250` requests per month.

- Public demo: [https://hc9og981g1.execute-api.us-west-2.amazonaws.com/demo/demo](https://hc9og981g1.execute-api.us-west-2.amazonaws.com/demo/demo)
- Public page check: HTTP `200`
- Public page SHA-256: `51c29111abc887d797c7ec47e0a153cd7304aebf703528fb082df59d807614c0`
- Controlled replay: HTTP `200`, `replayed:true`
- Replay elapsed time: `1.032928` seconds
- Replay response SHA-256: `e12f8f38e72a6c90541d99b9cf00cd7fc84fdce81a4c4709f8e81fea0d1cd7d9`
- API Gateway request ID: `d1daab17-5e52-4bf2-bf8b-df7bd02275da`
- API Gateway execution ID: `CRdF0E_8PHcEcAw=`
- API key: loaded only into process memory, cleared immediately, and never printed or persisted
- Function-specific concurrency reservation after activation: absent

The replay matched the reviewed deterministic request, packet, acknowledgment, authorized action, six active citations, superseded-memory exclusion, and four audit events. The `replayed:true` path returned the existing completed workflow before the embedding workflow, so it created no new embedding workflow. The fixed project remained `11111111-1111-4111-8111-111111111111`.

The public page is available without credentials. Running the fixed sanitized workflow requires the private judge-demo API key. Judges cannot supply arbitrary project IDs or content. This approved availability window ends September 15, 2026, when reserved concurrency `0` is the required shutdown state.

## Local submission-checkpoint validation

The August 16 local documentation checkpoint ran the repository's complete existing verification command without invoking AWS, Bedrock, API Gateway, or CockroachDB:

- Test suite: 11 files passed, 37 tests passed.
- TypeScript type checking: passed.
- ESLint: passed.
- TypeScript production build: passed.
- Lambda package validation: passed for clean ESM import, handler export, safe `GET /demo`, credential scan, and one-file ZIP structure. The locally rebuilt artifact was not uploaded.
- Infrastructure validation: passed through the two dedicated infrastructure tests.
- Static migration validation: passed for all four SQL files. No CockroachDB parser was used.
- Runtime-grant contract validation: passed for 13 insert targets, 13 conflict targets, two update targets, seven select sources, and seven Relay enums.
- Secret scan: passed across 70 repository files.
- Dependency audit: the live npm advisory service reported zero vulnerabilities.

No cloud resource, credential, database object, application row, Lambda setting, API route, repository remote, or publication target was changed during this documentation checkpoint.

## Public demonstration video

- URL: [https://youtu.be/Q8uF24Ft6uk](https://youtu.be/Q8uF24Ft6uk)
- Public duration: 2 minutes 38 seconds
- Public metadata title: `Wever Relay | Agentic Memory on CockroachDB and AWS`

The recording uses the local static interface and this sanitized evidence. It does not claim that the seven-row optimizer selected the Distributed Vector Index, and it does not describe the Lambda-backed public demo as currently available.

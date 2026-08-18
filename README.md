# Wever Relay

Wever Relay gives AI agents durable, attributable project memory across sessions and handoffs. Instead of passing an unstructured transcript, Relay stores project-scoped facts, decisions, evidence, failed approaches, and authorized next actions, then builds a compact continuation packet whose claims cite the exact source memories.

> Current deployment status, August 17, 2026: the CockroachDB schema, Distributed Vector Index, Lambda, API Gateway routes, Bedrock integration, and fixed judge workflow have completed one controlled production golden path. First use returned HTTP `201` with `replayed:false`; the exact replay returned HTTP `200` with `replayed:true`; all 13 deterministic database counts matched. CockroachDB Managed MCP independently reverified the fixed project through `mcp:read` access. The [public demonstration video](https://youtu.be/Q8uF24Ft6uk) is 2 minutes 38 seconds. The reduced-account judge runtime is active and the [public demo page](https://hc9og981g1.execute-api.us-west-2.amazonaws.com/demo/demo) has been verified from a clean browser session. Running the fixed workflow requires the private judge-demo API key. The availability window ends September 15, 2026. Devpost submission remains incomplete.

The repository contains no pre-existing application code.

## The problem

Agent work often loses its decision history between sessions. A new agent may receive a large transcript, miss an important constraint, revive a superseded decision, or mistake a plausible suggestion for an approved action. Relay turns that fragile handoff into a durable protocol:

1. Record each memory with project, type, authority, provenance, timestamp, and content hash.
2. Preserve superseded records for audit while excluding them from active guidance.
3. Retrieve semantically relevant active memories inside one mandatory project boundary.
4. Build a typed continuation packet with a citation for every included memory.
5. Persist the request, packet, acknowledgment, and audit events transactionally.
6. Return the same completed workflow on an identical idempotent replay.

## Architecture

```mermaid
flowchart LR
  A["Agent A records work"] --> APIGW["Amazon API Gateway"]
  J["Judge browser, fixed sanitized slot"] --> APIGW
  APIGW --> L["AWS Lambda"]
  L --> B["Amazon Bedrock Titan Embeddings G1"]
  L --> C["CockroachDB Cloud"]
  C --> V["Project-prefixed Distributed Vector Index"]
  C --> P["Cited continuation packet"]
  P --> ACK["Agent B acknowledgment"]
  M["Managed MCP, read-only proof complete"] -.-> C
```

### CockroachDB

CockroachDB is the authoritative memory and workflow store. The schema contains projects, actors, sessions, evidence references, memory and supersession state, 1,536-dimension embeddings, continuation requests, packets, citations, acknowledgments, and audit events. A serializable transaction with bounded SQLSTATE `40001` retries persists the complete handoff. Retrieval applies a mandatory `project_id` scope, cosine ordering, and supersession exclusion. The verified schema includes `memory_embeddings_project_cosine_idx`; the sanitized seven-row `EXPLAIN` selected ordinary indexes, so Distributed Vector Index planner use is not claimed.

The production proof created one deterministic workflow, then replayed it without creating duplicate workflow, packet, acknowledgment, memory, citation, embedding, or audit records. See [sanitized production proof](docs/SUBMISSION_PROOF.md).

### Amazon Bedrock

The Lambda uses Amazon Titan Embeddings G1 with model ID `amazon.titan-embed-text-v1`. The provider requires exactly 1,536 finite output values and rejects oversized inputs before invocation. The local test adapter is explicitly test-only and does not support production claims.

### AWS Lambda and API Gateway

`POST /handoffs` is the production operation and retains `AWS_IAM` authorization. The separate judge surface uses `GET /demo` for a browser page and API-key-metered `POST /demo/run` for a fixed sanitized workflow. The run endpoint accepts only an integer slot from 1 through 100 in a body no larger than 256 bytes. The server, not the browser, supplies the fixed project and workflow content.

The API key is a metering control, not a general authorization credential. It is never stored by the page in cookies, local storage, URLs, analytics, or logs. The successful controlled requests loaded it only into process memory and cleared it immediately afterward.

### Managed MCP

The second CockroachDB tool is CockroachDB Cloud Managed MCP. A receiving agent used a single-cluster connection authorized with `mcp:read` only to compare the stored packet, citations, active memory, supersession state, audit evidence, and all 13 deterministic counts with the application proof. See [Managed MCP and vector-index proof](docs/MANAGED_MCP_AND_VECTOR_INDEX_PROOF.md).

## Fixed sanitized judge workflow

The judge workflow demonstrates a community-garden planning handoff using a server-selected project. It records an objective, a constraint, evidence, a failed approach, a superseded decision, an approved replacement decision, and an authorized next step. The packet cites six active memories and visibly excludes the obsolete decision.

Each slot has a deterministic idempotency key. The first completed request persists the full workflow. A later identical request checks for the completed packet before embedding or transaction work and returns it with `replayed:true`. Judges cannot submit an arbitrary `project_id` or arbitrary memory content.

## Security and cost containment

- Every persistence and retrieval path is project-scoped.
- Superseded memories remain auditable but cannot be active guidance.
- Semantic similarity affects relevance, never authority.
- Only `approved` or `mandated` memory may authorize the next action.
- The runtime SQL identity has no DDL, role-management, cluster-setting, or administrative authority.
- Secrets are loaded from an encrypted SSM parameter and are never committed or returned.
- S3 is intentionally excluded; Relay stores external evidence metadata rather than evidence bytes.
- API Gateway rate, burst, and monthly quota controls bound the judge surface.
- The fixed 100-slot input space and replay-before-embedding behavior limit model cost.
- The reduced-account fallback has an account concurrency ceiling of `10`. API Gateway limits the judge workflow to rate `1`, burst `1`, and `250` requests per month.
- The approved judge window ends September 15, 2026, when reserved concurrency `0` is the required shutdown state.

## Local development

Requirements: Node.js 22 or newer and npm.

```sh
npm ci
npm run demo
```

The local demo uses adapters explicitly labeled `LOCAL_TEST_ONLY`: deterministic 32-dimension embeddings and in-memory evidence storage. It exercises domain behavior without contacting CockroachDB, Bedrock, Lambda, or API Gateway.

Run the complete local verification:

```sh
npm run verify
npm audit --audit-level=high
```

## Repository map

- `packages/core`: domain rules, project isolation, supersession, retrieval, packet citations, and audit events
- `packages/persistence-cockroach`: PostgreSQL-wire persistence, transaction retries, and project-scoped vector retrieval
- `packages/embedding-bedrock`: strict Titan Embeddings G1 provider
- `packages/production`: production contract, orchestration, and sanitized diagnostics
- `apps/api`: Lambda handler, runtime wiring, and fixed judge workflow
- `apps/demo`: local in-memory handoff scenario
- `migrations`: domain schema, Distributed Vector Index, runtime grants, and operator feature-setting step
- `infra`: reviewed AWS SAM mirror, deployment modes, and least-privilege IAM templates
- `docs`: architecture, security, operator plans, sanitized proof, and submission drafts

## Submission status

Completed:

- Live Lambda-to-Bedrock-to-CockroachDB first-use workflow
- Exact idempotent replay
- Project-scoped vector retrieval and supersession exclusion
- Deterministic database count verification
- Read-only CockroachDB Managed MCP verification
- Sanitized evidence capture
- Public 2-minute-38-second demonstration video
- Active public demo page verified from a clean browser
- Fixed judge replay verified with HTTP `200`, `replayed:true`, and unchanged deterministic identifiers

Still required:

- Complete and submit the Devpost entry

## License

MIT. See [LICENSE](LICENSE).

# Wever Relay

Wever Relay is durable project memory for AI work across sessions and agent handoffs. It records attributable, append-only memories and produces a narrowly relevant continuation packet whose claims cite source memory IDs.

> Status: the CockroachDB schema and Distributed Vector Index are live and catalog-verified. The reviewed Lambda, API Gateway, fixed demo routes, API key metering, and usage plan exist in `us-west-2`. Public `GET /demo` and authorization boundaries passed. The first authorized slot failed, and Lambda is disabled with reserved concurrency 0. The confirmed runtime-grant defect and a sanitized diagnostic replacement are repaired locally but unapplied. No real golden path or Managed MCP proof has passed.

No pre-existing application code was incorporated. The repository has no Git remote.

## Working local loop

Requirements: Node.js 22 or newer and npm.

```sh
npm install
npm run demo
```

The demo creates an unrelated sample project, records Agent A's work, supersedes an obsolete decision, retrieves active project-scoped memory for Agent B, builds a cited packet, records acknowledgment, and prints the audit trail. It uses adapters explicitly labeled `LOCAL_TEST_ONLY`: a deterministic 32-dimension embedding and in-memory evidence storage. These do not simulate or verify CockroachDB vector indexing, Bedrock, or externally managed evidence.

The controlled production boundary is one IAM-authenticated `POST /handoffs` Lambda operation. It uses `amazon.titan-embed-text-v1`, requires exactly 1,536 embedding values, persists the complete handoff in one retryable CockroachDB transaction, and performs mandatory project-scoped cosine retrieval. External evidence is stored as reference metadata only. S3 is intentionally excluded from this slice.

The separate judge route serves `GET /demo` from the same Lambda and accepts only `{"slot": <integer 1..100>}` at `POST /demo/run`. The server supplies the fixed sanitized project and seven-memory workflow. The deployed API key meters the run route but is not strong authorization. Reduced-account fallback uses rate 1, burst 1, and quota 250 per month. Lambda remains disabled until the separately controlled grant and diagnostic-artifact procedure passes.

Run every local check:

```sh
npm run verify
```

## Foundation components

- `packages/core`: domain rules, project isolation, append-only supersession, deterministic authorization, retrieval, packet citations, and audit events
- `packages/persistence-cockroach`: PostgreSQL-wire driver boundary, serializable transaction retries, complete persistence, and project-scoped vector retrieval
- `packages/embedding-bedrock`: strict Amazon Titan Embeddings G1 provider
- `packages/production`: validated production handoff contract and orchestration
- `apps/demo`: executable local handoff scenario
- `apps/api`: dependency-injected Lambda production API, fixed judge-demo page and mapper, SSM, Bedrock, and CockroachDB runtime wiring
- `apps/web`: restrained static flow scaffold with no fake controls
- `migrations`: separately reviewed ordinary schema, vector-index, runtime-grant, and operator-contingency steps
- `infra`: local AWS SAM review mirror and least-privilege IAM templates for the direct deployment
- `docs`: architecture, data, security, contest, MCP, AWS, and build records

## Non-negotiable invariants

Every retrieval is scoped to exactly one project. Superseded records remain auditable but cannot appear as active guidance. Semantic similarity affects relevance only, never authority. A next action appears as authorized only when an attributable record has `approved` or `mandated` authority. Evidence references remain distinct from interpretations.

## Pending controlled repair and proof

The five-table additive `SELECT` repair, sanitized diagnostic artifact, slot 1 state inspection, controlled retry, Managed MCP proof, repository publication, and demonstration video remain pending. No change may be applied while Lambda is disabled without separate approval. See the [diagnostic and grant repair](docs/RUNTIME_DIAGNOSTICS_AND_GRANT_REPAIR.md), [deployment proposal](docs/PRODUCTION_VERTICAL_SLICE_DEPLOYMENT.md), [live migration runbook](docs/LIVE_MIGRATION_RUNBOOK.md), and [architecture](docs/ARCHITECTURE.md).

## License

MIT. See [LICENSE](LICENSE).

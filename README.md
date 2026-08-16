# Wever Relay

Wever Relay is durable project memory for AI work across sessions and agent handoffs. It records attributable, append-only memories and produces a narrowly relevant continuation packet whose claims cite source memory IDs.

> Status: production vertical slice and fixed judge-demo hardening implemented locally. The reviewed CockroachDB schema and Distributed Vector Index are live and catalog-verified. The reviewed IAM role, log group, and inactive Lambda exist in `us-west-2`, but API Gateway and the public demo URL do not. Lambda, Amazon Bedrock, CockroachDB persistence, and Managed MCP have not yet completed a real end-to-end run.

No pre-existing application code was incorporated. The repository has no Git remote.

## Working local loop

Requirements: Node.js 22 or newer and npm.

```sh
npm install
npm run demo
```

The demo creates an unrelated sample project, records Agent A's work, supersedes an obsolete decision, retrieves active project-scoped memory for Agent B, builds a cited packet, records acknowledgment, and prints the audit trail. It uses adapters explicitly labeled `LOCAL_TEST_ONLY`: a deterministic 32-dimension embedding and in-memory evidence storage. These do not simulate or verify CockroachDB vector indexing, Bedrock, or externally managed evidence.

The controlled production boundary is one IAM-authenticated `POST /handoffs` Lambda operation. It uses `amazon.titan-embed-text-v1`, requires exactly 1,536 embedding values, persists the complete handoff in one retryable CockroachDB transaction, and performs mandatory project-scoped cosine retrieval. External evidence is stored as reference metadata only. S3 is intentionally excluded from this slice.

The separate judge route serves `GET /demo` from the same Lambda and accepts only `{"slot": <integer 1..100>}` at `POST /demo/run`. The server supplies the fixed sanitized project and seven-memory workflow. The proposed API key meters the run route but is not strong authorization. Standard deployment uses reserved concurrency 2. A reduced-account fallback is allowed only at an exact account quota of 10, omits positive reserved concurrency, and tightens metering to rate 1, burst 1, and quota 250 per month. No demo URL or key exists yet.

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
- `infra`: undeployed AWS SAM and proposed least-privilege IAM templates for Lambda, API Gateway, Bedrock, SSM, and logs
- `docs`: architecture, data, security, contest, MCP, AWS, and build records

## Non-negotiable invariants

Every retrieval is scoped to exactly one project. Superseded records remain auditable but cannot appear as active guidance. Semantic similarity affects relevance only, never authority. A next action appears as authorized only when an attributable record has `approved` or `mandated` authority. Evidence references remain distinct from interpretations.

## Pending controlled deployment work

The CockroachDB runtime identity and grants remain an unapplied proposal. AWS resources, demo metering resources, and the encrypted connection parameter do not exist, Bedrock account access has not been tested, and no real Lambda-to-Bedrock-to-CockroachDB handoff has run. Managed MCP, public URL verification, repository publication, and the demonstration video remain pending. See the [deployment proposal](docs/PRODUCTION_VERTICAL_SLICE_DEPLOYMENT.md), [live migration runbook](docs/LIVE_MIGRATION_RUNBOOK.md), and [architecture](docs/ARCHITECTURE.md).

## License

MIT. See [LICENSE](LICENSE).

# Wever Relay

Wever Relay is durable project memory for AI work across sessions and agent handoffs. It records attributable, append-only memories and produces a narrowly relevant continuation packet whose claims cite source memory IDs.

> Status: private local foundation, created August 2, 2026. It is not deployed or published. David manually reported that the empty live database has vector indexing enabled, but Codex has not connected to it. Live CockroachDB persistence, CockroachDB Cloud Managed MCP, distributed vector retrieval, AWS Lambda, and Amazon S3 have not been functionally verified.

No pre-existing application code was incorporated. The repository has no Git remote.

## Working local loop

Requirements: Node.js 22 or newer and npm.

```sh
npm install
npm run demo
```

The demo creates an unrelated sample project, records Agent A's work, supersedes an obsolete decision, retrieves active project-scoped memory for Agent B, builds a cited packet, records acknowledgment, and prints the audit trail. It uses adapters explicitly labeled `LOCAL_TEST_ONLY`: a deterministic 32-dimension embedding and in-memory evidence storage. These do not simulate or verify CockroachDB vector indexing or S3.

Run every local check:

```sh
npm run verify
```

## Foundation components

- `packages/core`: domain rules, project isolation, append-only supersession, deterministic authorization, retrieval, packet citations, and audit events
- `packages/persistence-cockroach`: parameterized, project-scoped CockroachDB vector query boundary
- `apps/demo`: executable local handoff scenario
- `apps/api`: intentionally nonfunctional Lambda boundary that returns `501` until cloud persistence is connected
- `apps/web`: restrained static flow scaffold with no fake controls
- `migrations`: separately reviewed ordinary schema, vector-index, runtime-grant, and operator-contingency steps
- `infra`: undeployed AWS SAM and proposed least-privilege IAM templates
- `docs`: architecture, data, security, contest, MCP, AWS, and build records

## Non-negotiable invariants

Every retrieval is scoped to exactly one project. Superseded records remain auditable but cannot appear as active guidance. Semantic similarity affects relevance only, never authority. A next action appears as authorized only when an attributable record has `approved` or `mandated` authority. Evidence references remain distinct from interpretations.

## Pending production work

The 1536-dimension production embedding provider has not been selected or implemented. Migrations have not been executed. The Managed MCP connection, CockroachDB role, S3 evidence adapter, Lambda API implementation, public demo, deployment, repository publication, and demonstration video all remain pending. See the [live migration runbook](docs/LIVE_MIGRATION_RUNBOOK.md), [architecture](docs/ARCHITECTURE.md), and [build log](docs/BUILD_LOG.md).

## License

MIT. See [LICENSE](LICENSE).

# Architecture

The foundation uses a small TypeScript core with explicit ports for persistence, embeddings, and evidence storage. Cloud details remain outside domain logic, allowing deterministic local testing without credentials.

```mermaid
flowchart LR
  A["Agent A records work"] --> API["Lambda API boundary"]
  API --> CORE["Relay domain core"]
  CORE --> CRDB["CockroachDB records and vectors"]
  API --> BEDROCK["Bedrock Titan G1 embeddings"]
  B["Agent B requests continuation"] --> MCP["Managed MCP, single cluster"]
  B --> API
  MCP --> CRDB
  CRDB --> CORE
  CORE --> P["Grounded continuation packet"]
  P --> ACK["Agent B acknowledgment"]
  ACK --> API
```

The production code implements these boundaries, but the diagram is not a claim of deployment or live end-to-end verification.

## Boundaries

The core owns authority checks, project scope, supersession, retrieval selection, packet sections, citations, and application audit events. It does not know connection strings, AWS APIs, or MCP authentication.

The CockroachDB package implements PostgreSQL-wire persistence with bounded retries for SQLSTATE `40001`. One transaction persists the handoff and performs semantic retrieval with both memory and embedding rows constrained to the same project before cosine ordering. The live query plan still requires controlled `EXPLAIN` verification.

Application data transactions remain distinct from schema migration. CockroachDB DDL is applied as ordered individual implicit transactions, with ordinary schema, vector-index creation, and runtime grants in separate files. The runtime identity receives no DDL authority.

Embedding providers return fixed-dimension vectors. The production provider invokes Amazon Titan Embeddings G1 with model ID `amazon.titan-embed-text-v1` and rejects every response that is not exactly 1,536 finite numbers. Changing the model or dimension requires a new migration, model versioning, and re-embedding plan. The local deterministic adapter remains only 32 dimensions and is deliberately incompatible with claims of production verification.

The production slice stores evidence reference metadata, including an external URI, media type, SHA-256, and byte length. It does not upload or retain evidence bytes. S3 is excluded because it is not required for the minimum architecture.

Managed MCP complements the application path. It gives an agent a visible, auditable way to inspect the same grounded data. It does not replace application authorization or relax project isolation.

## Request path

1. Authenticate the actor and bind a project at the edge.
2. Validate untrusted memory content and record provenance, authority, hash, and embedding in one project-scoped transaction.
3. For continuation, create a request and audit event.
4. Retrieve only active records with exact project prefix filtering, then rank relevant candidates semantically.
5. Apply deterministic type and authority rules. Never infer approval from prose or similarity.
6. Persist the packet content, content hash, source citations, and audit event transactionally.
7. Return a typed packet. Record the receiver's explicit acknowledgment separately.

## Local slice

The local scenario exercises steps 2 through 7 in memory. UUIDs and timestamps vary per run. It proves domain behavior, not cloud behavior.

# Architecture

The foundation uses a small TypeScript core with explicit ports for persistence, embeddings, and evidence storage. Cloud details remain outside domain logic, allowing deterministic local testing without credentials.

```mermaid
flowchart LR
  A["Agent A records work"] --> API["Lambda API boundary"]
  API --> CORE["Relay domain core"]
  CORE --> CRDB["CockroachDB records and vectors"]
  CORE --> S3["S3 evidence objects"]
  B["Agent B requests continuation"] --> MCP["Managed MCP, single cluster"]
  B --> API
  MCP --> CRDB
  CRDB --> CORE
  CORE --> P["Grounded continuation packet"]
  P --> ACK["Agent B acknowledgment"]
  ACK --> API
```

The diagram is the target architecture, not a claim of deployment.

## Boundaries

The core owns authority checks, project scope, supersession, retrieval selection, packet sections, citations, and application audit events. It does not know connection strings, AWS APIs, or MCP authentication.

The CockroachDB package will implement transactional persistence using PostgreSQL-compatible access. Retrieval constrains both memory and vector index prefix to one project before ranking by cosine distance. The foundation includes the query boundary, but no live driver or connection.

Application data transactions remain distinct from schema migration. CockroachDB DDL is applied as ordered individual implicit transactions, with ordinary schema, vector-index creation, and runtime grants in separate files. The runtime identity receives no DDL authority.

Embedding providers return fixed-dimension vectors. Production storage is designed for 1536 dimensions, chosen as a broadly supported text-embedding dimension and fixed explicitly in the migration. Changing it requires a new migration, model versioning, and re-embedding plan. The local deterministic adapter is only 32 dimensions and is deliberately incompatible with claims of production verification.

Evidence storage accepts bytes and returns a hash-addressed reference. The target S3 adapter will use encryption, versioning, Object Lock, project-prefixed object keys, and metadata containing the SHA-256 digest. The local adapter keeps bytes in process memory.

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

# Architecture

The foundation uses a small TypeScript core with explicit ports for persistence, embeddings, and evidence storage. Cloud details remain outside domain logic, allowing deterministic local testing without credentials.

```mermaid
flowchart LR
  A["Agent A records work"] --> API["Lambda API boundary"]
  J["Judge browser, fixed slot only"] --> API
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

The production code and bounded AWS surface implement these boundaries. The controlled first-use request and exact idempotent replay completed the Lambda-to-Bedrock-to-CockroachDB path. The Managed MCP connection shown with a dashed line independently reverified the fixed project through `mcp:read` access only.

## Boundaries

The core owns authority checks, project scope, supersession, retrieval selection, packet sections, citations, and application audit events. It does not know connection strings, AWS APIs, or MCP authentication.

The CockroachDB package implements PostgreSQL-wire persistence with bounded retries for SQLSTATE `40001`. One transaction persists the handoff and performs semantic retrieval with both memory and embedding rows constrained to the same project before cosine ordering. The live schema contains the project-prefixed Distributed Vector Index. A sanitized seven-row `EXPLAIN` selected ordinary indexes, so optimizer use of the Distributed Vector Index is not claimed.

Application data transactions remain distinct from schema migration. CockroachDB DDL is applied as ordered individual implicit transactions, with ordinary schema, vector-index creation, and runtime grants in separate files. The runtime identity receives no DDL authority.

Every production failure is assigned a closed workflow stage. The handler reconstructs a diagnostic from an explicit allowlist instead of serializing the source exception. CockroachDB `ON CONFLICT` targets require both `INSERT` and `SELECT`; the runtime grant validator derives that requirement from every persistence SQL literal and rejects drift.

Embedding providers return fixed-dimension vectors. The production provider invokes Amazon Titan Embeddings G1 with model ID `amazon.titan-embed-text-v1` and rejects every response that is not exactly 1,536 finite numbers. Changing the model or dimension requires a new migration, model versioning, and re-embedding plan. The local deterministic adapter remains only 32 dimensions and is deliberately incompatible with claims of production verification.

The production path also rejects any individual embedding input over 4,000 JavaScript characters or 8,000 UTF-8 bytes before it calls Bedrock. For a memory, the measured input includes type, content, and reasoning joined exactly as the provider receives them. Nothing is truncated.

The production slice stores evidence reference metadata, including an external URI, media type, SHA-256, and byte length. It does not upload or retain evidence bytes. S3 is excluded because it is not required for the minimum architecture.

Managed MCP complements the application path. It gave the receiving agent a visible, auditable way to inspect the same grounded data and all 13 deterministic counts through read-only access. It does not replace application authorization or relax project isolation.

## API boundaries

`POST /handoffs` is the production operation. API Gateway keeps the default `AWS_IAM` authorizer for it. The caller supplies the production contract, so controlled deployment remains limited to approved signed callers until caller-to-project authorization is implemented.

`GET /demo` and `POST /demo/run` are the separate judge surface. The page is served by the same Lambda. The run route has API Gateway authorization type `NONE` and an API key requirement used only for metering. It accepts no workflow contract. Its only accepted value is an integer slot from 1 through 100 in a JSON body no larger than 256 bytes.

The server maps every slot to the same fixed sanitized project and seven-memory scenario. It derives one idempotency key per slot and checks for a completed packet before embeddings. Project scope is supplied by server code, not by the browser. The page holds the demo key only in memory and sends it in `x-api-key`; it has no cookie, storage, query-string, logging, or analytics path.

The deployment has two explicit containment modes. Standard mode requires Lambda reserved concurrency 2 and API Gateway rate 2, burst 2, and quota 300 per month. Reduced-account fallback is valid only while the applied account concurrency quota equals 10. It omits positive function reserved concurrency and tightens API Gateway to rate 1, burst 1, and quota 250 per month. The SAM review mirror enforces the fallback quota precondition, and `infra/deployment-modes.json` records both mode contracts. Because fallback can permit as many as 10 simultaneous executions and API Gateway enforcement is best effort, it is weaker than standard mode. Fixed inputs, fixed project scope, 100 deterministic slots, replay-before-embedding, and immediate concurrency-zero shutdown are compensating controls. The demo must be disabled immediately after judging.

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

The judge demo route has local dependency-injected coverage through the production service and CockroachDB adapter boundary. The deployed first-use workflow returned HTTP `201`, and its exact replay returned HTTP `200` with `replayed:true`; the reviewed database query matched all 13 deterministic counts. Lambda is now deliberately disabled with reserved concurrency `0`, so the public page is not currently available. See [sanitized production proof](SUBMISSION_PROOF.md).

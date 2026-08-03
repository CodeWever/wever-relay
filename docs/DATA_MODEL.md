# Data model

## Identity and scope

`projects` is the isolation root. Actors and work sessions carry `project_id`. Every memory, embedding, evidence link, continuation object, acknowledgment, supersession, and audit event also carries it. Composite foreign keys prevent relationships across projects. Application queries must bind one authenticated project ID and never accept a project ID from memory content.

## Append-only memory

`memory_records` stores one attributable assertion with type, authority, content, optional reasoning, provenance, source URI, SHA-256 hash, session, actor, and capture time. Memory rows are not edited to revise history. `memory_supersessions` links an obsolete record to its replacement, with actor, reason, and timestamp. Active memory is the set with no superseding edge.

The database prevents self-supersession and more than one outgoing replacement per record. The domain service additionally rejects graph cycles. CockroachDB foreign keys and ordinary check constraints do not express that recursive graph invariant, so every write path must use the service and a live integration test must verify it.

The minimum types are objective, decision, constraint, protected asset, evidence, failed approach, open question, and authorized next step. Relay also defines proposed next step so a suggestion can be retained without being confused with authorization.

Authority is independent of content and has four explicit values: observation, proposal, approved, and mandated. The database and core both reject an authorized next step below approved authority. A proposal can never become approved through semantic ranking. `memory_record_state` derives an explicit active or superseded status from immutable records and supersession edges.

Evidence bytes are not memory prose. `evidence_references` stores URI, media type, byte size, and content hash. `memory_evidence` links interpretations to evidence without conflating them.

## Retrieval and packets

`memory_embeddings` stores `VECTOR(1536)` plus embedding model. Its vector index is prefixed by `project_id` and specifies `vector_cosine_ops`. Every accelerated query must constrain `project_id` to an exact value or CockroachDB will not use the prefix as intended.

`continuation_requests` stores the receiver's goal, its hash, and a project-scoped idempotency key. `continuation_packets` stores packet content separately from its hash. `packet_citations` maps each constrained packet section and ordinal to its exact memory source. A unique partial index permits at most one `next_authorized_action` citation per packet. `packet_acknowledgments` records the receiving actor and time.

`audit_events` records retrieval requests, selected memory IDs, packet creation, acknowledgment, and later MCP tool activity. Details are structured JSON, but secrets and raw connection strings are forbidden.

## Indexes

Ordinary indexes support project-wide recency, type and recency, session history, authority, memory-hash lookup, both supersession directions, continuation status, citation reverse lookup, single authorized-action enforcement, and audit chronology, type, or subject. Unique constraints already index packet citations and acknowledgments by packet, so redundant indexes are omitted. Active status is derived by an anti-join backed by the unique `(project_id, superseded_memory_id)` constraint rather than stored as mutable state. The vector index supports project-prefix cosine retrieval.

## Transaction expectations

Memory insertion, embedding insertion, and evidence links should commit atomically. Packet creation, citations, request completion, and audit should also commit atomically. Continuation request retries use stable project-scoped idempotency keys. SQL `IF NOT EXISTS` clauses check names only and do not prove schema equivalence, so the first live application requires an empty-object preflight and `SHOW CREATE` verification. Schema DDL must not be wrapped in one explicit transaction.

`memory_embeddings.embedding` is non-null, but the row itself is optional. A memory awaiting embedding has no `memory_embeddings` row. This keeps the vector index free of null embeddings, so a partial vector index is unnecessary.

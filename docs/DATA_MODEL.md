# Data model

## Identity and scope

`projects` is the isolation root. Actors and work sessions carry `project_id`. Every memory, embedding, evidence link, continuation object, acknowledgment, supersession, and audit event also carries it. Composite foreign keys prevent relationships across projects. Application queries must bind one authenticated project ID and never accept a project ID from memory content.

## Append-only memory

`memory_records` stores one attributable assertion with type, authority, content, optional reasoning, provenance, source URI, SHA-256 hash, session, actor, and capture time. Memory rows are not edited to revise history. `memory_supersessions` links an obsolete record to its replacement, with actor, reason, and timestamp. Active memory is the set with no superseding edge.

The minimum types are objective, decision, constraint, protected asset, evidence, failed approach, open question, and authorized next step. Relay also defines proposed next step so a suggestion can be retained without being confused with authorization.

Authority is independent of content and has four explicit values: observation, proposal, approved, and mandated. The database and core both reject an authorized next step below approved authority. A proposal can never become approved through semantic ranking. `memory_record_state` derives an explicit active or superseded status from immutable records and supersession edges.

Evidence bytes are not memory prose. `evidence_references` stores URI, media type, byte size, and content hash. `memory_evidence` links interpretations to evidence without conflating them.

## Retrieval and packets

`memory_embeddings` stores `VECTOR(1536)` plus embedding model. Its vector index is prefixed by `project_id` and specifies `vector_cosine_ops`. Every accelerated query must constrain `project_id` to an exact value or CockroachDB will not use the prefix as intended.

`continuation_requests` stores the receiver's goal and its hash. `continuation_packets` stores a packet hash. `packet_citations` maps each packet section and ordinal to its exact memory source. `packet_acknowledgments` records the receiving actor and time.

`audit_events` records retrieval requests, selected memory IDs, packet creation, acknowledgment, and later MCP tool activity. Details are structured JSON, but secrets and raw connection strings are forbidden.

## Indexes

Ordinary indexes support project plus type and recency, session history, authority, supersession reverse lookup, continuation status, and audit type or subject. The vector index supports project-prefix cosine retrieval. The operator-only cluster setting is isolated from ordinary migrations.

## Transaction expectations

Memory insertion, embedding insertion, and evidence links should commit atomically. Packet creation, citations, request completion, and audit should also commit atomically. Idempotency should use stable request keys at the API edge in a future migration. SQL migrations use `IF NOT EXISTS` where reruns are safe, while data mutations should use explicit uniqueness constraints rather than silent retries.

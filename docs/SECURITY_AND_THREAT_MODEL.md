# Security and threat model

## Protected properties

Relay protects project separation, instruction authority, provenance, evidence confidentiality and integrity, handoff correctness, audit continuity, and cloud credentials. Evidence is potentially sensitive even when its surrounding memory is not.

## Trust boundaries and controls

Memory content, goals, evidence metadata, and model output are untrusted input. Authentication establishes actor identity. Authorization binds actors to a project before queries run. Project IDs are repeated in composite foreign keys and SQL predicates. Retrieval must fail closed when project scope is missing or inconsistent.

Authority is structured data assigned by deterministic policy, never extracted from persuasive prose. Semantic similarity affects relevance only. Packet construction chooses the next action only from an active `authorized_next_step` record with approved or mandated authority. An LLM may suggest an action, but cannot manufacture authorization.

Supersession is an append-only edge. Old records remain visible to audit, while active retrieval excludes them. Database constraints prevent self-links and duplicate outgoing replacements, while the domain service rejects longer cycles. Packet citations make every included claim traceable to a memory ID. Content and evidence SHA-256 hashes expose accidental or malicious mutation.

No logs may contain credentials, full connection strings, OAuth tokens, evidence bytes, or unredacted sensitive memory. Structured logs should use IDs, operation names, outcome, latency, and hashes. Error responses must not echo backend values.

Schema migration authority and runtime authority are separate. The planned `wever_relay_app` identity receives data access only, with no administrator membership, role management, cluster settings, object ownership, schema creation, delete, or grant option. Table-level update is limited to work-session and continuation-request state transitions and must be audited by the application.

## Principal threats

- Cross-project retrieval: prevent with authenticated project binding, composite foreign keys, exact project predicates on records and vector prefixes, and negative isolation tests.
- Prompt injection in memory: treat content as quoted data, delimit it in prompts, forbid content from changing tool policy, and apply deterministic authority after retrieval.
- Poisoned memory: require actor provenance, authority, hashes, source evidence, supersession, anomaly monitoring, and review for elevated authority.
- Instruction revival: exclude superseded records from active candidates before semantic scoring and show supersession in audit views.
- Evidence tampering: store only reference metadata in Relay, require a SHA-256 value, and verify externally managed evidence against that hash before trust. Evidence bytes and storage policy remain outside the frozen slice.
- MCP overreach: prefer OAuth, bind the single cluster, use a narrow database role, begin read-only, review tool audit activity, and never expose organization-wide access to a judge.
- Credential disclosure: store the database connection in an approved secrets facility or encrypted SSM parameter, inject only at runtime, redact it, rotate after incidents, and never persist it in Relay tables.
- Resource exhaustion: cap content size, memory and evidence counts, vector query limit, packet size, request rate, and Lambda concurrency. Monitor CockroachDB request units and Bedrock invocation volume.
- Replay and duplicate acknowledgment: add API idempotency keys and preserve unique packet, actor acknowledgment constraints.

## Remaining security work

The proposed API uses IAM authentication, but caller-to-project authorization is not implemented and the request currently supplies `projectId`. The controlled deployment must therefore remain limited to one approved operator and sanitized projects until an edge authorization policy exists. Rate limiting, packet-size limits, concurrency limits, audit retention review, incident response, and external penetration testing remain incomplete. Local dependency review passed, but no cloud security control has been functionally verified.

# Security and threat model

## Protected properties

Relay protects project separation, instruction authority, provenance, evidence confidentiality and integrity, handoff correctness, audit continuity, and cloud credentials. Evidence is potentially sensitive even when its surrounding memory is not.

## Trust boundaries and controls

Memory content, goals, evidence metadata, and model output are untrusted input. Authentication establishes actor identity. Authorization binds actors to a project before queries run. Project IDs are repeated in composite foreign keys and SQL predicates. Retrieval must fail closed when project scope is missing or inconsistent.

Authority is structured data assigned by deterministic policy, never extracted from persuasive prose. Semantic similarity affects relevance only. Packet construction chooses the next action only from an active `authorized_next_step` record with approved or mandated authority. An LLM may suggest an action, but cannot manufacture authorization.

Supersession is an append-only edge. Old records remain visible to audit, while active retrieval excludes them. Database constraints prevent self-links and duplicate outgoing replacements, while the domain service rejects longer cycles. Packet citations make every included claim traceable to a memory ID. Content and evidence SHA-256 hashes expose accidental or malicious mutation.

No logs may contain credentials, full connection strings, OAuth tokens, evidence bytes, or unredacted sensitive memory. Structured logs should use IDs, operation names, outcome, latency, and hashes. Error responses must not echo backend values.

Schema migration authority and runtime authority are separate. The planned `wever_relay_app` identity receives data access only, with no administrator membership, role management, cluster settings, object ownership, schema creation, delete, or grant option. Table-level update is limited to work-session and continuation-request state transitions and must be audited by the application.

CockroachDB ordinary table grants cannot restrict `UPDATE` to selected columns. The frozen proposal therefore accepts table-wide `UPDATE` on only `work_sessions` and `continuation_requests`. The adapter issues updates only for `ended_at`, `status`, and `completed_at`. This is an accepted least-privilege limitation, not a claim of column-level enforcement.

`0003_runtime_grants.sql` revokes direct `CREATE` from the proposed application identity but does not change the built-in `public` role. Effective inherited `CREATE` remains a cutover stop condition. No shared-role revoke is authorized by this checkpoint.

The browser demo is not a general application API. It accepts only `{"slot": <integer 1..100>}` as `application/json`, rejects bodies over 256 bytes and every extra property before loading runtime dependencies, and maps the slot to fixed server-side sanitized values. Production input remains unavailable through that route.

The demo API key is a metering identifier, not strong authorization. It is kept only in page memory and a request header. Judges receive no AWS keys. API Gateway quotas are best effort, so reserved concurrency, fixed token input, deterministic slots, monitoring, and a concurrency-zero kill switch provide additional containment.

## Principal threats

- Cross-project retrieval: prevent with authenticated project binding, composite foreign keys, exact project predicates on records and vector prefixes, and negative isolation tests.
- Prompt injection in memory: treat content as quoted data, delimit it in prompts, forbid content from changing tool policy, and apply deterministic authority after retrieval.
- Poisoned memory: require actor provenance, authority, hashes, source evidence, supersession, anomaly monitoring, and review for elevated authority.
- Instruction revival: exclude superseded records from active candidates before semantic scoring and show supersession in audit views.
- Evidence tampering: store only reference metadata in Relay, require a SHA-256 value, and verify externally managed evidence against that hash before trust. Evidence bytes and storage policy remain outside the frozen slice.
- MCP overreach: prefer OAuth, bind the single cluster, use a narrow database role, begin read-only, review tool audit activity, and never expose organization-wide access to a judge.
- Credential disclosure: store the database connection in an approved secrets facility or encrypted SSM parameter, inject only at runtime, redact it, rotate after incidents, and never persist it in Relay tables.
- Resource exhaustion: cap embedding input at 4,000 characters and 8,000 UTF-8 bytes, retain memory and evidence counts, limit the vector query, accept only 100 fixed demo slots, target 2 requests per second with burst 2 and a monthly quota of 300, and reserve Lambda concurrency at 2. Monitor CockroachDB request units and Bedrock invocation volume. Quotas are not hard cost ceilings.
- Replay and duplicate acknowledgment: add API idempotency keys and preserve unique packet, actor acknowledgment constraints.

## Remaining security work

The production API uses IAM authentication, but caller-to-project authorization is not implemented and its request supplies `projectId`. Controlled production use must remain limited to approved signed operators and sanitized projects until an edge authorization policy exists. The judge route avoids that exposure by fixing the project on the server.

Rate, quota, concurrency, body, and Titan bounds are implemented as local definitions but are not cloud-verified. API Gateway quota enforcement is best effort, and simultaneous first attempts can duplicate embedding work before one transaction wins. Audit retention review, budgets, incident response, and external penetration testing remain incomplete. No cloud security control has been functionally verified.

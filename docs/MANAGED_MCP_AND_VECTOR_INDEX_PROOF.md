# Managed MCP and vector-index proof

Checkpoint date: August 16, 2026

This document records sanitized, read-only evidence from CockroachDB Cloud Managed MCP. It contains no OAuth token, database password, connection URL, private hostname, API key, stored vector, memory content, packet payload, or audit payload.

## Environment and authorization

- Repository checkpoint: `8624e27ca8a78d3b1fcf5663328986360491adc5`
- MCP server: `https://cockroachlabs.cloud/mcp`
- CockroachDB Cloud cluster: `wever-relay`
- Cluster ID: `3c1a3116-e2f4-40ec-a931-ddf81fd70322`
- Database and schema: `wever_relay.public`
- Fixed sanitized project: `11111111-1111-4111-8111-111111111111`
- Authorization: CockroachDB OAuth completed with the `mcp:read` scope only.

The local MCP configuration allowed exactly these seven tools:

1. `list_clusters`
2. `get_cluster`
3. `list_databases`
4. `list_tables`
5. `get_table_schema`
6. `select_query`
7. `explain_query`

No MCP write tool was enabled. The evidence run observed only these read-only tools. SQL data checks used aggregate `SELECT` statements only. The plan check used `explain_query` only.

## Managed MCP object verification

Managed MCP confirmed the exact cluster ID, cluster name, database, and `public` schema. Schema inspection was limited to the objects required for the existing slot-1 proof:

- `projects`
- `actors`
- `work_sessions`
- `evidence_references`
- `memory_records`
- `memory_evidence`
- `memory_supersessions`
- `memory_record_state`
- `memory_embeddings`
- `continuation_requests`
- `continuation_packets`
- `packet_citations`
- `packet_acknowledgments`
- `audit_events`

## Deterministic count proof

Every project-scoped expected count matched the actual count returned through Managed MCP:

| Table | Expected | Actual | Match |
|---|---:|---:|:---:|
| projects | 1 | 1 | Yes |
| actors | 2 | 2 | Yes |
| work_sessions | 1 | 1 | Yes |
| evidence_references | 1 | 1 | Yes |
| memory_records | 7 | 7 | Yes |
| memory_evidence | 1 | 1 | Yes |
| memory_supersessions | 1 | 1 | Yes |
| memory_embeddings | 7 | 7 | Yes |
| continuation_requests | 1 | 1 | Yes |
| continuation_packets | 1 | 1 | Yes |
| packet_citations | 6 | 6 | Yes |
| packet_acknowledgments | 1 | 1 | Yes |
| audit_events | 4 | 4 | Yes |

Aggregate integrity checks also confirmed:

- The fixed project exists.
- The deterministic continuation request, packet, acknowledgment, work session, evidence reference, and supersession IDs each matched the previously recorded proof.
- Both deterministic actor IDs, all seven memory IDs, and all four audit-event IDs matched their expected sets.
- `memory_record_state` contained six active memories and one superseded memory for the fixed project.
- The packet contained six citations to six distinct memory IDs.
- All six cited memories were active. Zero cited memories were superseded.
- Each deterministic memory occurred once and had one embedding.
- Four expected audit events occurred once each.
- No duplicate workflow, packet, acknowledgment, memory, citation, embedding, supersession, or audit row was found.
- Every inspected relationship remained scoped to the fixed project.

This independently confirms the packet, acknowledgment, active-memory retrieval evidence, superseded-memory exclusion, audit evidence, deterministic identifiers, and idempotent replay result recorded in [the sanitized production proof](SUBMISSION_PROOF.md).

## Distributed Vector Index metadata

Migration and live schema evidence agreed on the following definition:

- Index: `memory_embeddings_project_cosine_idx`
- Table: `public.memory_embeddings`
- Prefix column: `project_id`
- Vector column: `embedding`
- Vector type: `VECTOR(1536)`
- Operator class: `vector_cosine_ops`
- Production distance operator: `<=>`
- Distance meaning: cosine distance

The production retrieval query in `packages/persistence-cockroach/src/retrieval.ts` binds both the embedding and memory rows to the same project. It excludes rows with a matching supersession, excludes proposed next steps, allows authorized next steps only at approved or mandated authority, orders by cosine distance then capture time descending then memory ID ascending, and uses the configured production limit of 20.

## Sanitized EXPLAIN evidence

The first attempt to bind a complete 1536-value vector literal was rejected before planning because the Managed MCP query exceeded its 16,384-character limit. The stored embedding was held only in ephemeral process memory and was never printed or written. A second read-only `explain_query` kept the comparison embedding entirely server-side in a scalar source from the fixed project and succeeded.

The successful sanitized plan was:

```text
top-k: +cosine_distance, -captured_at, +id; k = 20
  render
    filter: supersession id IS NULL
      cross join
        scan: memory_embeddings@memory_embeddings_pkey
          exact stored-embedding source span: REDACTED
        lookup join: memory_embeddings@memory_embeddings_pkey
          project predicate: REDACTED fixed project
          lookup join, left outer: memory_supersessions@memory_supersessions_project_id_superseded_memory_id_key
            project predicate: REDACTED fixed project
            filter: proposed_next_step excluded; authorized_next_step restricted to approved or mandated
              index join: memory_records@memory_records_pkey
                scan: memory_records@memory_records_project_id_id_key
                  exact project span: REDACTED
```

The plan preserved the required project scope, active-memory anti-join, authority filters, cosine-distance ordering, deterministic tie-breakers, and limit. It named these ordinary indexes:

- `memory_embeddings@memory_embeddings_pkey`
- `memory_records@memory_records_project_id_id_key`
- `memory_records@memory_records_pkey`
- `memory_supersessions@memory_supersessions_project_id_superseded_memory_id_key`

It did not name `memory_embeddings_project_cosine_idx`. The server-side stored-embedding source also introduced a cross join that is not present when the application supplies a bound vector parameter. This evidence therefore does not prove that the optimizer selects the Distributed Vector Index for the deployed parameterized query.

## Conclusion and safety record

**VECTOR INDEX EXISTS, QUERY-PLAN USAGE NOT PROVEN**

- Managed MCP verification passed for the fixed project and all 13 deterministic counts.
- OAuth authorization and the configured tool allowlist were read-only.
- No MCP write tool was enabled or called.
- No database data, schema, index, grant, identity, role, or setting was changed.
- No AWS service was accessed or changed.
- No password, connection URL, SSM value, API key, OAuth token, stored vector value, or sensitive payload was printed, written, or included in documentation.
- No Lambda, API Gateway, Bedrock, or public demo invocation occurred.

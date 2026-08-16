# Sanitized diagnostics and runtime grant repair

Status: historical repair checkpoint. The grant repair and diagnostic Lambda artifact were applied under later separate approvals. The controlled first-use workflow and exact replay passed, and Lambda was returned to reserved concurrency `0`. Do not rerun these repair procedures against the verified live deployment. Current sanitized evidence is recorded in `SUBMISSION_PROOF.md`.

## Diagnostic contract

Production failures use exactly one closed stage: `runtime_configuration`, `ssm_parameter_load`, `database_initialization`, `completed_handoff_lookup`, `embedding_batch`, `transaction_begin`, `identity_persistence`, `evidence_persistence`, `memory_persistence`, `embedding_persistence`, `relationship_persistence`, `request_persistence`, `semantic_retrieval`, `packet_persistence`, `acknowledgment_persistence`, `workflow_finalization`, or `response_construction`.

The reconstructed failure object may contain only `stage`, `errorName`, `serviceCode`, `awsHttpStatus`, `awsRequestId`, `sqlState`, `severity`, `schema`, `table`, and `constraint`. String values must also match bounded identifier formats, and HTTP status must be an integer from 100 through 599. Unsafe or undefined values are omitted. The original error and its arbitrary enumerable properties are never serialized.

Raw messages, stack traces, SQL, parameters, bodies, headers, API keys, SSM values, URLs, usernames, passwords, memory content, packet JSON, and embeddings are prohibited. The public response remains `{"error":"The handoff could not be completed"}`.

## Confirmed grant defect and exact repair

CockroachDB requires `SELECT` in addition to `INSERT` for `INSERT ... ON CONFLICT`. All thirteen runtime insert targets use conflict handling. The earlier contract omitted `SELECT` on five targets. The first guaranteed failure for an unused slot was the project insert.

Exact additive live repair, executed under a later separate approval:

```sql
GRANT SELECT ON TABLE
  projects,
  actors,
  memory_evidence,
  packet_citations,
  audit_events
TO wever_relay_app;
```

Exact rollback, not executed:

```sql
REVOKE SELECT ON TABLE
  projects,
  actors,
  memory_evidence,
  packet_citations,
  audit_events
FROM wever_relay_app;
```

The result is table-wide read access, not access restricted to the fixed project or selected columns. Runtime SQL must retain every `project_id` predicate and fixed-project input boundary. The repair grants no delete, DDL, role management, database creation, schema creation, cluster settings, system privileges, administration, or grant option.

## Discrepancy-only catalog verification

Run as an authorized administrator in the selected `wever_relay` database after the grant. A correct result is zero rows. Any row is a stop condition. The query checks effective object and system privileges, including inherited privileges.

```sql
WITH
  runtime_tables (object_name) AS (
    VALUES ('projects'), ('actors'), ('work_sessions'),
      ('evidence_references'), ('memory_records'), ('memory_evidence'),
      ('memory_supersessions'), ('memory_embeddings'),
      ('continuation_requests'), ('continuation_packets'),
      ('packet_citations'), ('packet_acknowledgments'), ('audit_events')
  ),
  runtime_types (object_name) AS (
    VALUES ('actor_kind'), ('memory_type'), ('authority_level'),
      ('provenance_kind'), ('continuation_status'),
      ('audit_event_type'), ('packet_section')
  ),
  expected (database_name, schema_name, object_name, object_type, privilege_type, is_grantable) AS (
    SELECT 'wever_relay', '', '', 'database', 'CONNECT', false
    UNION ALL SELECT 'wever_relay', 'public', '', 'schema', 'USAGE', false
    UNION ALL SELECT 'wever_relay', 'public', object_name, 'type', 'USAGE', false FROM runtime_types
    UNION ALL SELECT 'wever_relay', 'public', object_name, 'table', 'INSERT', false FROM runtime_tables
    UNION ALL SELECT 'wever_relay', 'public', object_name, 'table', 'SELECT', false FROM runtime_tables
    UNION ALL SELECT 'wever_relay', 'public', 'work_sessions', 'table', 'UPDATE', false
    UNION ALL SELECT 'wever_relay', 'public', 'continuation_requests', 'table', 'UPDATE', false
  ),
  actual AS (
    SELECT database_name,
           coalesce(schema_name, '') AS schema_name,
           coalesce(object_name, '') AS object_name,
           object_type,
           privilege_type,
           is_grantable
    FROM [SHOW GRANTS FOR wever_relay_app]
    WHERE database_name = 'wever_relay'
    UNION ALL
    SELECT '', '', '', 'system', privilege_type, is_grantable
    FROM [SHOW SYSTEM GRANTS FOR wever_relay_app]
  )
SELECT CASE WHEN expected.privilege_type IS NULL THEN 'unexpected' ELSE 'missing' END AS issue,
       coalesce(expected.database_name, actual.database_name) AS database_name,
       coalesce(expected.schema_name, actual.schema_name) AS schema_name,
       coalesce(expected.object_name, actual.object_name) AS object_name,
       coalesce(expected.object_type, actual.object_type) AS object_type,
       coalesce(expected.privilege_type, actual.privilege_type) AS privilege_type,
       coalesce(expected.is_grantable, actual.is_grantable) AS is_grantable
FROM expected
FULL OUTER JOIN actual
  ON actual.database_name = expected.database_name
 AND actual.schema_name = expected.schema_name
 AND actual.object_name = expected.object_name
 AND actual.object_type = expected.object_type
 AND actual.privilege_type = expected.privilege_type
 AND actual.is_grantable = expected.is_grantable
WHERE expected.privilege_type IS NULL OR actual.privilege_type IS NULL
ORDER BY issue, object_type, object_name, privilege_type;
```

## Slot 1 partial-state inspection

This read-only block returns expected and actual counts without content, hashes, embeddings, packet JSON, audit details, actor names, URLs, or credentials. Do not run it as the runtime identity.

```sql
SELECT 'projects' AS table_name, 1 AS expected_count, count(*) AS actual_count FROM projects
WHERE id = '11111111-1111-4111-8111-111111111111'::UUID
UNION ALL SELECT 'actors', 2, count(*) FROM actors
WHERE project_id = '11111111-1111-4111-8111-111111111111'::UUID
  AND id IN ('96ecff2a-9977-8bef-9802-8306469455d4'::UUID, '84990a8f-b681-8174-993b-b15cbae98e59'::UUID)
UNION ALL SELECT 'work_sessions', 1, count(*) FROM work_sessions
WHERE project_id = '11111111-1111-4111-8111-111111111111'::UUID AND id = 'b5a404e3-20f1-8800-8c8c-fdf01e1ad04a'::UUID
UNION ALL SELECT 'evidence_references', 1, count(*) FROM evidence_references
WHERE project_id = '11111111-1111-4111-8111-111111111111'::UUID AND id = '1e8ef662-1588-8e33-bcb4-38fdc565a721'::UUID
UNION ALL SELECT 'memory_records', 7, count(*) FROM memory_records
WHERE project_id = '11111111-1111-4111-8111-111111111111'::UUID
  AND id IN ('a0b4b11a-6abb-8d3e-9c1c-b5efb4a7c108'::UUID, 'd7992e93-1180-80ce-99ba-36ff1fd34453'::UUID,
    'd2c42aa5-98df-8534-92b8-0b18deeaea8b'::UUID, '5af32191-5dde-8c64-bd16-129e32966b47'::UUID,
    '05aebc48-117b-853d-a457-e71453f6223d'::UUID, '056fbcd5-7138-8988-8e56-9ca987f95e8c'::UUID,
    'f4b55eeb-7d1b-8423-9280-220c1ffc4f7f'::UUID)
UNION ALL SELECT 'memory_evidence', 1, count(*) FROM memory_evidence
WHERE project_id = '11111111-1111-4111-8111-111111111111'::UUID
  AND memory_id = '05aebc48-117b-853d-a457-e71453f6223d'::UUID AND evidence_id = '1e8ef662-1588-8e33-bcb4-38fdc565a721'::UUID
UNION ALL SELECT 'memory_supersessions', 1, count(*) FROM memory_supersessions
WHERE project_id = '11111111-1111-4111-8111-111111111111'::UUID AND id = '80be37f3-ae91-8b6c-a0bf-dee7422308a5'::UUID
UNION ALL SELECT 'memory_embeddings', 7, count(*) FROM memory_embeddings
WHERE project_id = '11111111-1111-4111-8111-111111111111'::UUID
  AND memory_id IN ('a0b4b11a-6abb-8d3e-9c1c-b5efb4a7c108'::UUID, 'd7992e93-1180-80ce-99ba-36ff1fd34453'::UUID,
    'd2c42aa5-98df-8534-92b8-0b18deeaea8b'::UUID, '5af32191-5dde-8c64-bd16-129e32966b47'::UUID,
    '05aebc48-117b-853d-a457-e71453f6223d'::UUID, '056fbcd5-7138-8988-8e56-9ca987f95e8c'::UUID,
    'f4b55eeb-7d1b-8423-9280-220c1ffc4f7f'::UUID)
UNION ALL SELECT 'continuation_requests', 1, count(*) FROM continuation_requests
WHERE project_id = '11111111-1111-4111-8111-111111111111'::UUID
  AND id = '67ca3e4c-48e2-892c-b5e2-5c48279f706a'::UUID AND idempotency_key = 'judge-demo-v1-slot-001'
UNION ALL SELECT 'continuation_packets', 1, count(*) FROM continuation_packets
WHERE project_id = '11111111-1111-4111-8111-111111111111'::UUID AND id = 'dd2c3307-c5d1-8289-a436-b27b45cc93e2'::UUID
UNION ALL SELECT 'packet_citations', 6, count(*) FROM packet_citations
WHERE project_id = '11111111-1111-4111-8111-111111111111'::UUID AND packet_id = 'dd2c3307-c5d1-8289-a436-b27b45cc93e2'::UUID
UNION ALL SELECT 'packet_acknowledgments', 1, count(*) FROM packet_acknowledgments
WHERE project_id = '11111111-1111-4111-8111-111111111111'::UUID AND id = '2f497e5a-75b5-803b-acaf-2725b0c7476b'::UUID
UNION ALL SELECT 'audit_events', 4, count(*) FROM audit_events
WHERE project_id = '11111111-1111-4111-8111-111111111111'::UUID
  AND id IN ('3dbac0e1-76a9-8f52-a310-c0dbe7362cd1'::UUID, '478d2d09-60c6-8d20-b6cc-ed9e897289a6'::UUID,
    '45a2e1c2-ac3a-843d-a6d2-858d835e80bd'::UUID, '12843677-0622-8523-ac70-77f87a284f12'::UUID)
ORDER BY table_name;
```

- All-zero actual counts mean the failed transaction committed nothing.
- A complete expected set means the transaction committed before a later failure.
- Any incomplete set contradicts the reviewed atomic transaction path. Stop before retrying slot 1.

## Proposed dependency order

1. Keep Lambda reserved concurrency at 0.
2. Run the slot 1 count inspection as an authorized database administrator.
3. Stop on incomplete counts. Treat a complete set as replayable and all-zero counts as unused.
4. Apply only the five-table additive grant after separate approval.
5. Run the discrepancy query and require zero rows.
6. Upload only the separately reviewed diagnostic artifact while concurrency remains 0.
7. Verify code hash, runtime, architecture, handler, active state, successful update, and concurrency 0.
8. Obtain separate approval before re-enabling or invoking.
9. Run slot 1 according to its count result. On failure, inspect only the sanitized diagnostic and restore concurrency 0 immediately.

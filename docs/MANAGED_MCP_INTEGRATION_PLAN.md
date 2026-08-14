# Managed MCP integration plan

Status: controlled read-only workflow specified, but not configured or executed. No Managed MCP connection, OAuth application, token, API key, role, cluster change, or query was created or executed.

CockroachDB Cloud Managed MCP is part of the product handoff, not merely developer tooling. During the final demo, Agent B receives a Relay packet through the application, then uses Managed MCP to inspect the cited memory IDs, authority, provenance, supersession state, and evidence hashes in CockroachDB. The displayed MCP result must match the packet and audit trail. This makes database-grounded verification a visible agent action.

## Authentication and scope

Use OAuth where practical because CockroachDB recommends its short-lived tokens over long-lived API keys. Configure the MCP endpoint at `https://cockroachlabs.cloud/mcp` with the single-cluster header for `wever-relay`. CockroachDB documents that a single-cluster connection rejects tool calls naming another cluster. Do not use the default organization-wide scope.

Create a narrow CockroachDB identity later. Begin with read-only access to views that expose only project-bound handoff data needed by the demo. If write functionality is required for acknowledgment, expose a narrowly controlled stored operation or separate application endpoint instead of granting broad SQL write access. Never use the administrative SQL user as the agent identity.

The application runtime identity `wever_relay_app` is not automatically the Managed MCP identity. MCP should use a separate read-only identity or equivalent scoped authorization so an agent cannot inherit application write privileges.

## Safe tool workflow

1. Agent B receives an authenticated project ID and packet ID from Relay.
2. Policy allows only predefined inspection intents and parameterized project and packet identifiers.
3. MCP lists or queries the packet and its citation rows from a safe view.
4. MCP queries active memory records for those cited IDs and shows authority, provenance, and hashes.
5. Relay and CockroachDB audit activity is captured with actor, project, tool name, redacted parameters, result status, and time.
6. Agent B compares the grounded rows with the packet and acknowledges through the application API.

Memory content remains untrusted data. Tool output must not be treated as policy instructions. The MCP client must not run memory-supplied SQL or switch clusters.

## Judge fallback

A public judge should not need access to David's private CockroachDB organization. The public demo will show the live MCP interaction in the video and an in-app, read-only verification view backed by the application API. For hands-on judging, provision a time-limited demo identity scoped only to sanitized demo data if CockroachDB supports the required safe flow. If that cannot be done, provide a deterministic public demo path that exercises CockroachDB vector retrieval through Lambda, plus captured redacted MCP audit evidence. Clearly label recorded MCP evidence and never represent a local fixture as a live MCP call.

This fallback preserves organization privacy but does not satisfy the integration by itself. Before submission, the live product and video must visibly prove meaningful Managed MCP use.

## Frozen vertical-slice verification

After the Lambda handoff returns `projectId` and `packetId`, the receiving agent must use Managed MCP to perform these read-only checks against the same CockroachDB cluster:

1. Read the matching `continuation_packets` row and compare `packet_sha256` and `packet_content` with the Lambda response.
2. Read ordered `packet_citations` rows joined to `memory_record_state` using both `project_id` and memory ID.
3. Confirm every cited row belongs to the requested project and that its status is `active`.
4. Confirm any `next_authorized_action` citation has `approved` or `mandated` authority.
5. Read linked evidence SHA-256 values without retrieving external evidence bytes.
6. Read the four application audit events for the request and packet.
7. Record a separately authorized `mcp_tool_called` audit event through the application boundary only if that write is added later. The read-only MCP identity itself must not receive audit-table write access.

Proposed read-only identity scope:

- `CONNECT` on only `wever_relay`
- `USAGE` on only schema `public`
- `SELECT` on `continuation_packets`, `packet_citations`, `memory_record_state`, `memory_evidence`, `evidence_references`, and `audit_events`
- No table insert, update, delete, DDL, schema creation, cluster setting, role management, ownership, or grant option

Identity creation, OAuth authorization, single-cluster binding, and grants require separate operator approval. They are not part of the Lambda deployment change set.

## Verification checklist for later

- OAuth flow completes with an approved redirect.
- Single-cluster scoping rejects a different cluster ID.
- Narrow role cannot access unrelated databases or privileged statements.
- Safe views filter one project and omit sensitive content.
- Packet citations match queried memory rows and superseded guidance is absent.
- Cloud and application audit events show the MCP tool activity.
- Tokens and connection details do not appear in logs, screenshots, video, or repository.

Official reference: [Connect to the CockroachDB Cloud MCP Server](https://www.cockroachlabs.com/docs/cockroachcloud/connect-to-the-cockroachdb-cloud-mcp-server).

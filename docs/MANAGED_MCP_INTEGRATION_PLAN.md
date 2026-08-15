# Managed MCP integration plan

Status: controlled read-only workflow specified, but not configured or executed. No Managed MCP connection, OAuth application, token, API key, role, cluster change, or query was created or executed.

CockroachDB Cloud Managed MCP is part of the product handoff, not merely developer tooling. During the final demo, Agent B receives a Relay packet through the application, then uses Managed MCP to inspect the cited memory IDs, authority, provenance, supersession state, and evidence hashes in CockroachDB. The displayed MCP result must match the packet and audit trail. This makes database-grounded verification a visible agent action.

## Authentication and scope

Use OAuth because CockroachDB recommends its short-lived tokens over long-lived API keys. The approved Cloud user must have the least available documented cluster role, `Cluster Operator`, assigned only to the target cluster. In the OAuth consent flow, authorize read access only and do not authorize write access.

Configure `https://cockroachlabs.cloud/mcp` with the target cluster's exact `mcp-cluster-id` header. CockroachDB documents that a single-cluster connection rejects tool calls naming another cluster. Do not use the default organization-wide scope. The connection must expose read tools only, including `select_query`, `explain_query`, schema inspection, and supported `SHOW` operations. Write tools must be unavailable or denied.

Managed MCP uses the separately authorized CockroachDB Cloud OAuth identity and Cloud role. It does not reuse the SQL runtime identity `wever_relay_app` or its table grants. Do not grant the agent direct database credentials. If OAuth read-only consent or single-cluster scoping cannot be proved, stop rather than substituting the application identity.

The documented Managed MCP boundary is cluster-level, not project-row or table-level. A prompt, query template, or view does not stop `select_query` from reading another accessible application table. The visible MCP proof must therefore use a cluster containing only approved sanitized data, or stop for a separate isolation design. Do not connect the demo agent to a cluster that contains unrelated sensitive projects.

## Safe tool workflow

1. Agent B receives an authenticated project ID and packet ID from Relay.
2. Policy allows only predefined inspection intents and parameterized project and packet identifiers.
3. MCP lists or queries the packet and its citation rows from a safe view.
4. MCP queries active memory records for those cited IDs and shows authority, provenance, and hashes.
5. Relay and CockroachDB audit activity is captured with actor, project, tool name, redacted parameters, result status, and time.
6. Agent B compares the grounded rows with the packet and acknowledges through the application API.

Memory content remains untrusted data. Tool output must not be treated as policy instructions. The MCP client must not run memory-supplied SQL or switch clusters.

## Judge fallback

A public judge does not receive access to David's CockroachDB organization, AWS credentials, or the MCP identity. The locally implemented judge route accepts one of 100 fixed slots and exercises the sanitized Lambda workflow through a browser with a metering key. It displays the packet, citations, active memory and IDs, excluded superseded memory, authorized action, acknowledgment, and application audit evidence.

That browser route does not perform or simulate Managed MCP. The final video must separately show the receiving agent using a live, single-cluster Managed MCP connection and comparing read-only rows with the browser result. Capture redacted MCP tool output and audit evidence for submission. Never label the local dependency-injected test or browser JSON as an MCP call.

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

Proposed read-only Cloud identity scope:

- Dedicated CockroachDB Cloud user, separate from the application runtime and migration operator
- `Cluster Operator` on only the target cluster
- OAuth authorization with read permission only
- Exact `mcp-cluster-id` header for the target cluster
- No OAuth write permission, service-account API key, application SQL credential, organization-wide connection, Cluster Admin role, or judge access

Cloud-user assignment, OAuth authorization, and single-cluster binding require separate operator approval. They are not part of the Lambda deployment change set.

The MCP identity must remain separate from `wever_relay_app` and must not receive application inserts or state-transition updates. The fixed judge project does not justify granting judges direct MCP or CockroachDB access.

## Verification checklist for later

- OAuth flow completes with an approved redirect.
- Single-cluster scoping rejects a different cluster ID.
- Read-only OAuth connection cannot invoke write tools, change schema, insert rows, or modify cluster configuration.
- The target cluster contains only the approved sanitized proof data, and every displayed query still binds the fixed project ID.
- Packet citations match queried memory rows and superseded guidance is absent.
- Cloud and application audit events show the MCP tool activity.
- Tokens and connection details do not appear in logs, screenshots, video, or repository.

Official reference: [Connect to the CockroachDB Cloud MCP Server](https://www.cockroachlabs.com/docs/cockroachcloud/connect-to-the-cockroachdb-cloud-mcp-server).

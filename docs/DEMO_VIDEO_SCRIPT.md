# Demo video script and shot list

Target duration: 2 minutes 35 seconds

Status: local draft. Do not record the public-demo shots until a separately approved window temporarily enables Lambda. Managed MCP shots require an already-configured, authenticated, single-cluster read-only connection. Do not show browser developer tools, credentials, API keys, connection URLs, SSM values, terminal history, or unsanitized logs.

## 0:00 to 0:20 | The problem

### Visual

Show a simple title card, then a crowded transcript fading into three risks: lost constraint, revived obsolete decision, and ambiguous authority.

### Narration

"AI agents can do meaningful work, but the handoff between sessions is still fragile. A transcript can bury constraints, revive an obsolete decision, or make an unapproved suggestion look authoritative. Wever Relay turns that handoff into durable, cited project memory."

## 0:20 to 0:45 | Architecture

### Visual

Show the README architecture diagram. Highlight API Gateway and Lambda, Bedrock Titan Embeddings G1, CockroachDB tables and Distributed Vector Index, then the continuation packet.

### Narration

"Relay runs on AWS Lambda behind API Gateway. Titan Embeddings G1 creates 1,536-dimensional vectors. CockroachDB stores the complete workflow and performs project-prefixed cosine retrieval. Deterministic rules, not similarity, decide which memory is active and which next action is authorized."

## 0:45 to 1:15 | First-use workflow

### Visual

During an approved enabled window, open the public `GET /demo` page from a clean browser session, then show the previously captured sanitized slot-1 first-use evidence. Do not send another slot-1 request. Display only the safe result fields: HTTP `201`, `replayed:false`, fixed project, packet sections, six citations, excluded superseded memory, acknowledgment, and audit evidence.

### Narration

"The judge route accepts only a fixed sanitized slot. The server selects the project and workflow, so the browser cannot inject an arbitrary project ID. First use records seven memories, excludes the superseded decision, retrieves six active sources, and creates a cited packet and acknowledgment in one retryable transaction."

### Required evidence

- Public URL visible without showing the API key
- HTTP `201` and `replayed:false`
- Fixed project ID
- Six ordered citations
- Superseded decision excluded
- Authorized next action and acknowledgment

## 1:15 to 1:35 | Idempotent replay

### Visual

Show the sanitized replay evidence: HTTP `200`, `replayed:true`, matching request, packet, and acknowledgment IDs. Place the 13-table expected-versus-actual count table beside it.

### Narration

"The exact replay returns the same completed handoff before embedding or transaction work. It reports `replayed:true`, preserves every deterministic identifier, and leaves all 13 database counts unchanged. That prevents duplicate memories, packets, acknowledgments, citations, embeddings, and audit events."

## 1:35 to 2:05 | CockroachDB evidence and Managed MCP

### Visual

Only after Managed MCP is configured, show the receiving agent using the CockroachDB Cloud Managed MCP read tool. Keep the single-cluster binding visible without exposing tokens. Show read-only results for the fixed project: packet, acknowledgment, six citations joined to active memory, excluded superseded memory, four audit events, and matching deterministic counts.

### Narration

"The receiving agent independently verifies the handoff through CockroachDB Managed MCP. The read-only result confirms the stored packet, active cited memory, supersession state, acknowledgment, and audit evidence. This is a real database-grounded agent check, not a local mock or browser simulation."

### Stop condition

If Managed MCP is unavailable or requires a new credential workflow, omit this shot and do not claim the integration is complete. The submission cannot present the MCP requirement as finished until this visible proof exists.

## 2:05 to 2:25 | Why it matters

### Visual

Show a compact chain: attributable memory, project-scoped retrieval, cited packet, acknowledgment, audit trail.

### Narration

"Autonomous agents need more than a good answer. They need continuity that preserves provenance, authority, project boundaries, and the history of what changed. Relay lets the next agent continue from verified state instead of guessing from conversation history."

## 2:25 to 2:35 | Close

### Visual

Wever Relay title and one-line pitch. If the demo window is closed, do not label the URL as currently live.

### Narration

"Wever Relay is durable, auditable memory for production agent handoffs."

## Recording checklist

- Temporarily enable Lambda only under separate approval.
- Verify the public page from a clean browser before recording.
- Never display or narrate an API key, credential, URL containing credentials, SSM value, or sensitive log.
- Show first use and replay from the captured sanitized evidence. Do not send another slot-1 request.
- Capture Managed MCP only through the approved read-only single-cluster connection.
- Restore reserved concurrency `0` immediately after the recording window.
- Keep the final exported video below three minutes.

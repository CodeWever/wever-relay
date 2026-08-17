# Demo video script and shot list

Target duration: 2 minutes 50 seconds

Status: recorded and published as the [2-minute-38-second public demonstration](https://youtu.be/Q8uF24Ft6uk). The recording used only the local static interface and existing sanitized proof. It did not invoke Lambda, API Gateway, Bedrock, CockroachDB, or the public demo.

## Recording setup

Open only these four recording sources:

1. `apps/web/index.html` in Chrome, loaded locally as the title and interface surface.
2. `README.md` in Visual Studio Code Markdown Preview, positioned at the architecture diagram.
3. `docs/SUBMISSION_PROOF.md` in Markdown Preview, positioned first at the HTTP proof and then at the 13-count table.
4. `docs/MANAGED_MCP_AND_VECTOR_INDEX_PROOF.md` in Markdown Preview, positioned first at the deterministic count proof and then at the vector conclusion.

Hide the bookmarks bar, notifications, desktop icons, unrelated tabs, terminal windows, and the browser address bar when practical. Use a single 16:9 recording region and 125 to 150 percent document zoom.

## 0:00 to 0:15 | Title and problem

### Screen action

Show the local static Wever Relay interface. Keep the title and five-step handoff flow centered.

### Narration

"AI agents can do meaningful work, but handoffs between sessions are fragile. A transcript can bury constraints, revive an obsolete decision, or make an unapproved suggestion look authoritative. Wever Relay turns that handoff into durable, cited project memory."

## 0:15 to 0:40 | Architecture and material platform use

### Screen action

Switch to the README architecture diagram. Move the pointer once from API Gateway and Lambda to Bedrock, CockroachDB, Managed MCP, and the cited packet.

### Narration

"Relay runs on AWS Lambda behind API Gateway. Amazon Titan Embeddings G1 creates 1,536-dimensional vectors. CockroachDB is the source of truth for project memory, supersession state, transactions, citations, acknowledgments, audit events, and project-scoped cosine retrieval. Managed MCP gives the receiving agent a separate read-only verification path."

## 0:40 to 1:10 | Fixed sanitized workflow

### Screen action

Return briefly to the static interface, then switch to the first-use section of `SUBMISSION_PROOF.md`. Highlight only the fixed project, HTTP `201`, `replayed:false`, and the sentence describing six active citations and the excluded superseded decision.

### Narration

"The frozen judge workflow is fixed and sanitized. The server selects the project and scenario, so a browser cannot inject arbitrary project data. In the controlled live proof, first use returned HTTP 201 with replayed false. It recorded seven memories, excluded the superseded decision, retrieved six active sources, and created a cited continuation packet and acknowledgment in one retryable transaction."

## 1:10 to 1:40 | Idempotent replay

### Screen action

Scroll within `SUBMISSION_PROOF.md` to the replay result and then the 13-table count grid. Keep deterministic identifiers and request IDs out of the zoomed recording region unless needed.

### Narration

"The exact replay returned HTTP 200 with replayed true and the same completed handoff before embedding or transaction work. Every deterministic identifier matched, and all 13 expected CockroachDB counts remained unchanged. No duplicate memory, embedding, packet, citation, acknowledgment, supersession, or audit row was created."

## 1:40 to 2:10 | Managed MCP database evidence

### Screen action

Switch to the deterministic count table and integrity bullets in `MANAGED_MCP_AND_VECTOR_INDEX_PROOF.md`. Show the read-only scope, matching counts, six active citations, zero superseded citations, and no-duplicates result.

### Narration

"The receiving agent then independently reverified the fixed project through CockroachDB Cloud Managed MCP with mcp read access only. It confirmed the packet, acknowledgment, six citations to active memory, zero citations to superseded memory, four audit events, deterministic identifiers, project isolation, and every one of the 13 expected counts. This was a real database-grounded agent check, not a local mock."

## 2:10 to 2:35 | Distributed Vector Index and honest planner result

### Screen action

Scroll to the Distributed Vector Index metadata and conclusion. Show `memory_embeddings_project_cosine_idx`, `project_id`, `VECTOR(1536)`, `vector_cosine_ops`, and the bold conclusion. Do not show a vector value.

### Narration

"The live schema includes a Distributed Vector Index named memory embeddings project cosine index, prefixed by project ID over 1,536-dimensional vectors. The seven-row sanitized explain selected ordinary indexes, so we do not claim optimizer use on this tiny dataset. The honest result is: the vector index exists, but query-plan usage is not proven."

## 2:35 to 2:50 | Closing value proposition

### Screen action

Return to the local Wever Relay title. End on the centered five-step flow. Do not display or describe the public URL as currently available.

### Narration

"Autonomous agents need more than retrieval. They need provenance, authority, project boundaries, supersession, idempotency, and an audit trail. Wever Relay lets the next agent continue from verified state instead of guessing from conversation history."

## Recording checklist

- Record the local/static interface and sanitized evidence only.
- Do not enable or invoke the public demo.
- Do not send another slot-1 request or any other slot.
- Do not open AWS, SSM, browser developer tools, a terminal, or a password manager during recording.
- Do not display credentials, private payloads, embedding vectors, OAuth tokens, API keys, or connection data.
- Keep the final exported video below three minutes.
- Watch the complete export once before upload and verify the narration matches the evidence.

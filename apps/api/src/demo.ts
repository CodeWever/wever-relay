import type { ProductionHandoffInput, ProductionHandoffResult } from "../../../packages/production/src/types.js";

export const DEMO_FIXED_PROJECT_ID = "11111111-1111-4111-8111-111111111111";
export const DEMO_MAX_BODY_BYTES = 256;
export const DEMO_MIN_SLOT = 1;
export const DEMO_MAX_SLOT = 100;

const EXCLUDED_SUPERSEDED_MEMORY = {
  key: "old-decision",
  content: "Use the shaded east lot.",
  reason: "Sun survey invalidated the east lot."
} as const;

export interface DemoRunInput {
  slot: number;
}

export function buildDemoHandoffInput(slot: number): ProductionHandoffInput {
  if (!Number.isInteger(slot) || slot < DEMO_MIN_SLOT || slot > DEMO_MAX_SLOT) throw new Error("Demo slot is outside the fixed range");
  const provenanceType = "human_instruction" as const;
  return {
    projectId: DEMO_FIXED_PROJECT_ID,
    projectName: "Northstar Community Garden Demo",
    recordingActorName: "Relay Demo Recorder",
    receivingActorName: "Relay Demo Receiver",
    goal: "Continue the permit-ready plan without repeating failed site choices.",
    idempotencyKey: `judge-demo-v1-slot-${slot.toString().padStart(3, "0")}`,
    evidence: [{
      key: "permit",
      storageUri: "https://evidence.invalid/sanitized-permit-confirmation",
      mediaType: "text/plain",
      contentSha256: "a".repeat(64),
      byteLength: 45
    }],
    memories: [
      { key: "objective", type: "objective", authority: "mandated", content: "Prepare a permit-ready community garden proposal.", provenanceType },
      { key: "old-decision", type: "decision", authority: "approved", content: EXCLUDED_SUPERSEDED_MEMORY.content, reasoning: "It appeared closest to water.", provenanceType },
      { key: "constraint", type: "constraint", authority: "mandated", content: "Do not disturb the protected oak trees.", provenanceType },
      { key: "failed", type: "failed_approach", authority: "observation", content: "The east lot receives too little sun.", provenanceType },
      { key: "evidence", type: "evidence", authority: "observation", content: "The permit office confirmed the west plot is eligible.", provenanceType, evidenceKeys: ["permit"] },
      { key: "action", type: "authorized_next_step", authority: "approved", content: "Draft the west-plot site plan using the permit checklist.", provenanceType },
      { key: "new-decision", type: "decision", authority: "approved", content: "Use the sunny west plot.", reasoning: "Sun survey and permit evidence support it.", provenanceType }
    ],
    supersession: {
      supersededMemoryKey: EXCLUDED_SUPERSEDED_MEMORY.key,
      supersedingMemoryKey: "new-decision",
      reason: EXCLUDED_SUPERSEDED_MEMORY.reason
    }
  };
}

export function buildDemoResult(slot: number, result: ProductionHandoffResult) {
  const activeMemory = [
    ...(result.packet.objective === null ? [] : [result.packet.objective]),
    ...result.packet.constraints,
    ...result.packet.decisions,
    ...result.packet.failedApproaches,
    ...result.packet.evidence,
    ...result.packet.openQuestions,
    ...(result.packet.nextAuthorizedAction === null ? [] : [result.packet.nextAuthorizedAction])
  ];
  return {
    mode: "FIXED_SANITIZED_JUDGE_DEMO",
    slot,
    fixedProjectId: DEMO_FIXED_PROJECT_ID,
    replayed: result.replayed,
    packet: result.packet,
    citations: result.packet.citations,
    activeMemory,
    activeMemoryIds: result.retrievedMemoryIds,
    excludedSupersededMemory: EXCLUDED_SUPERSEDED_MEMORY,
    authorizedAction: result.packet.nextAuthorizedAction,
    acknowledgment: { id: result.acknowledgmentId, packetId: result.packetId },
    auditEvidence: [
      { type: "retrieval_requested", subjectId: result.requestId },
      { type: "memory_retrieved", subjectId: result.requestId, memoryIds: result.retrievedMemoryIds },
      { type: "packet_created", subjectId: result.packetId },
      { type: "packet_acknowledged", subjectId: result.packetId, acknowledgmentId: result.acknowledgmentId }
    ]
  };
}

export const DEMO_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Wever Relay Demo</title>
  <style>
    :root { color-scheme: light; font-family: system-ui, sans-serif; background: #f5f2ea; color: #17211b; }
    body { max-width: 58rem; margin: 0 auto; padding: 2rem 1rem 4rem; }
    main { background: #fff; border: 1px solid #c8d0ca; border-radius: 12px; padding: 1.5rem; box-shadow: 0 8px 30px #18322112; }
    form { display: grid; grid-template-columns: minmax(12rem, 1fr) 8rem auto; gap: .75rem; align-items: end; margin: 1.5rem 0; }
    label { display: grid; gap: .35rem; font-weight: 650; }
    input, button { font: inherit; padding: .65rem .75rem; border: 1px solid #718078; border-radius: 7px; }
    button { background: #174c36; color: #fff; border-color: #174c36; cursor: pointer; font-weight: 700; }
    button:disabled { opacity: .65; cursor: wait; }
    pre { min-height: 10rem; overflow: auto; white-space: pre-wrap; word-break: break-word; background: #122019; color: #e7f5eb; padding: 1rem; border-radius: 8px; }
    .status { min-height: 1.5rem; font-weight: 650; }
    @media (max-width: 42rem) { form { grid-template-columns: 1fr; } }
  </style>
</head>
<body>
<main>
  <h1>Wever Relay</h1>
  <p>Wever Relay preserves attributable project memory across agent handoffs, excludes superseded guidance, retrieves active context inside one fixed project, and returns a cited continuation packet with an authorized next action, acknowledgment, and audit evidence.</p>
  <form id="demo-form">
    <label>Demo access key<input id="access-key" type="password" autocomplete="off" required></label>
    <label>Slot<input id="slot" type="number" min="1" max="100" step="1" value="1" required></label>
    <button id="run" type="submit">Run Relay</button>
  </form>
  <div id="status" class="status" role="status" aria-live="polite"></div>
  <pre id="result" aria-label="Relay result">Choose a slot and run the fixed sanitized workflow.</pre>
</main>
<script>
  const form = document.getElementById("demo-form");
  const status = document.getElementById("status");
  const output = document.getElementById("result");
  const button = document.getElementById("run");
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    button.disabled = true;
    status.textContent = "Running the fixed Relay scenario...";
    output.textContent = "";
    try {
      const accessKey = document.getElementById("access-key").value;
      const slot = Number(document.getElementById("slot").value);
      const response = await fetch("demo/run", {
        method: "POST",
        credentials: "omit",
        headers: { "content-type": "application/json", "x-api-key": accessKey },
        body: JSON.stringify({ slot })
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(typeof payload.error === "string" ? payload.error : "Demo request failed");
      status.textContent = payload.replayed ? "Completed from the persisted slot without new embeddings." : "Completed and persisted the slot.";
      output.textContent = JSON.stringify({
        packet: payload.packet,
        citations: payload.citations,
        activeMemory: payload.activeMemory,
        activeMemoryIds: payload.activeMemoryIds,
        excludedSupersededMemory: payload.excludedSupersededMemory,
        authorizedAction: payload.authorizedAction,
        acknowledgment: payload.acknowledgment,
        auditEvidence: payload.auditEvidence
      }, null, 2);
    } catch (error) {
      status.textContent = "The demo did not complete.";
      output.textContent = error instanceof Error ? error.message : "Demo request failed";
    } finally {
      button.disabled = false;
    }
  });
</script>
</body>
</html>`;

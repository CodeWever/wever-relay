import { runScenario } from "./scenario.js";

const { packet, acknowledgment, store, adapterLabels } = await runScenario();
const render = (items: readonly { id: string; content: string }[]) => items.map(({ id, content }) => ({ memoryId: id, content }));

console.log(JSON.stringify({
  mode: "LOCAL SIMULATION ONLY",
  adapters: adapterLabels,
  packet: {
    id: packet.id,
    objective: packet.objective === undefined ? null : { memoryId: packet.objective.id, content: packet.objective.content },
    constraints: render(packet.constraints), decisions: render(packet.decisions), failedApproaches: render(packet.failedApproaches),
    evidence: render(packet.evidence), openQuestions: render(packet.openQuestions),
    nextAuthorizedAction: packet.nextAuthorizedAction === undefined ? null : { memoryId: packet.nextAuthorizedAction.id, content: packet.nextAuthorizedAction.content },
    citations: packet.citations
  },
  acknowledgment,
  auditTrail: store.audit
}, null, 2));

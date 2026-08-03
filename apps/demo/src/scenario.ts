import { DeterministicTestEmbeddingProvider, InMemoryTestEvidenceStorage, RelayService, createInMemoryStore } from "../../../packages/core/src/index.js";

export async function runScenario() {
  const store = createInMemoryStore();
  const service = new RelayService(store, new DeterministicTestEmbeddingProvider());
  const evidenceStorage = new InMemoryTestEvidenceStorage();
  const project = service.createProject("Northstar Community Garden");
  const agentA = service.createActor(project.id, "Agent A", "agent");
  const agentB = service.createActor(project.id, "Agent B", "agent");
  const session = service.startSession(project.id, agentA.id);
  const provenance = { sourceKind: "human_instruction" as const, capturedByActorId: agentA.id };
  const evidence = await evidenceStorage.put(project.id, new TextEncoder().encode("Permit office confirmed plot eligibility."), "text/plain");
  service.addEvidence(evidence);

  await service.recordMemory({ projectId: project.id, sessionId: session.id, actorId: agentA.id, type: "objective", authority: "mandated", content: "Prepare a permit-ready community garden proposal.", provenance });
  const oldDecision = await service.recordMemory({ projectId: project.id, sessionId: session.id, actorId: agentA.id, type: "decision", authority: "approved", content: "Use the shaded east lot.", reasoning: "It appeared closest to water.", provenance });
  await service.recordMemory({ projectId: project.id, sessionId: session.id, actorId: agentA.id, type: "constraint", authority: "mandated", content: "Do not disturb the protected oak trees.", provenance });
  await service.recordMemory({ projectId: project.id, sessionId: session.id, actorId: agentA.id, type: "failed_approach", authority: "observation", content: "The east lot failed because it receives too little sun.", provenance });
  await service.recordMemory({ projectId: project.id, sessionId: session.id, actorId: agentA.id, type: "evidence", authority: "observation", content: "The permit office confirmed the west plot is eligible.", provenance, evidenceReferenceIds: [evidence.id] });
  await service.recordMemory({ projectId: project.id, sessionId: session.id, actorId: agentA.id, type: "authorized_next_step", authority: "approved", content: "Draft the west-plot site plan using the permit checklist.", provenance });
  const newDecision = await service.recordMemory({ projectId: project.id, sessionId: session.id, actorId: agentA.id, type: "decision", authority: "approved", content: "Use the sunny west plot.", reasoning: "Sun survey and permit evidence support it.", provenance });
  service.supersede({ projectId: project.id, supersededMemoryId: oldDecision.id, supersedingMemoryId: newDecision.id, actorId: agentA.id, reason: "Sun survey invalidated the east-lot assumption." });

  const packet = await service.requestContinuation(project.id, agentB.id, "Continue the permit-ready garden plan without repeating failed site choices.");
  const acknowledgment = service.acknowledge(project.id, packet.id, agentB.id);
  return { store, project, oldDecision, packet, acknowledgment, adapterLabels: { embeddings: "LOCAL_TEST_ONLY", evidence: evidenceStorage.name } };
}

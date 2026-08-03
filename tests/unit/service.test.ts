import { describe, expect, it } from "vitest";
import { DeterministicTestEmbeddingProvider, RelayService, createInMemoryStore } from "../../packages/core/src/index.js";

describe("RelayService authority and isolation", () => {
  it("rejects a proposed next step as authorized", async () => {
    const store = createInMemoryStore();
    const service = new RelayService(store, new DeterministicTestEmbeddingProvider());
    const project = service.createProject("Test");
    const actor = service.createActor(project.id, "Agent", "agent");
    const session = service.startSession(project.id, actor.id);
    await expect(service.recordMemory({ projectId: project.id, sessionId: session.id, actorId: actor.id, type: "authorized_next_step", authority: "proposal", content: "Do it", provenance: { sourceKind: "agent_observation", capturedByActorId: actor.id } })).rejects.toThrow("approved or mandated");
  });

  it("blocks cross-project actors from requesting memory", async () => {
    const store = createInMemoryStore();
    const service = new RelayService(store, new DeterministicTestEmbeddingProvider());
    const first = service.createProject("First");
    const second = service.createProject("Second");
    const actor = service.createActor(first.id, "Agent", "agent");
    await expect(service.requestContinuation(second.id, actor.id, "steal context")).rejects.toThrow("Project scope violation");
  });
});

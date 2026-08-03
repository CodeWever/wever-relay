import { describe, expect, it } from "vitest";
import { runScenario } from "../../apps/demo/src/scenario.js";

describe("local handoff loop", () => {
  it("returns active project-scoped records, citations, and a complete audit trail", async () => {
    const { project, oldDecision, packet, acknowledgment, store } = await runScenario();
    const citedIds = packet.citations.map(({ memoryId }) => memoryId);
    expect(packet.projectId).toBe(project.id);
    expect(packet.decisions.map(({ content }) => content)).toContain("Use the sunny west plot.");
    expect(citedIds).not.toContain(oldDecision.id);
    expect(packet.nextAuthorizedAction?.authority).toBe("approved");
    expect(packet.citations.every(({ memoryId }) => store.memories.some(({ id, projectId }) => id === memoryId && projectId === project.id))).toBe(true);
    expect(acknowledgment.packetId).toBe(packet.id);
    expect(store.audit.map(({ type }) => type)).toEqual(["retrieval_requested", "memory_retrieved", "packet_created", "packet_acknowledged"]);
  });
});

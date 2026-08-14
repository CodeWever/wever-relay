import { describe, expect, it } from "vitest";
import { BedrockTitanEmbeddingProvider, TITAN_EMBEDDINGS_DIMENSION, TITAN_EMBEDDINGS_MODEL_ID } from "../../packages/embedding-bedrock/src/provider.js";

describe("BedrockTitanEmbeddingProvider", () => {
  it("invokes Titan G1 and requires exactly 1536 finite values", async () => {
    const calls: unknown[] = [];
    const expected = Array.from({ length: TITAN_EMBEDDINGS_DIMENSION }, (_, index) => index / TITAN_EMBEDDINGS_DIMENSION);
    const provider = new BedrockTitanEmbeddingProvider((input) => {
      calls.push(input);
      return Promise.resolve({ body: new TextEncoder().encode(JSON.stringify({ embedding: expected, inputTextTokenCount: 4 })) });
    });

    await expect(provider.embed("  grounded memory  ")).resolves.toEqual(expected);
    expect(provider.name).toBe(TITAN_EMBEDDINGS_MODEL_ID);
    expect(calls).toHaveLength(1);
    const call = calls[0] as { modelId: string; contentType: string; accept: string; body: Uint8Array };
    expect(call.modelId).toBe("amazon.titan-embed-text-v1");
    expect(call.contentType).toBe("application/json");
    expect(call.accept).toBe("application/json");
    expect(JSON.parse(new TextDecoder().decode(call.body))).toEqual({ inputText: "grounded memory" });
  });

  it("rejects a response with the wrong vector length", async () => {
    const provider = new BedrockTitanEmbeddingProvider(() => Promise.resolve({ body: new TextEncoder().encode(JSON.stringify({ embedding: [1, 2, 3] })) }));
    await expect(provider.embed("memory")).rejects.toThrow("exactly 1536");
  });
});

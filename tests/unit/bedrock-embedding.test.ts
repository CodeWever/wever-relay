import { describe, expect, it } from "vitest";
import { BedrockTitanEmbeddingProvider, TITAN_EMBEDDINGS_DIMENSION, TITAN_EMBEDDINGS_MODEL_ID, TITAN_MAX_REVIEWED_INPUT_BYTES, TITAN_MAX_REVIEWED_INPUT_CHARACTERS } from "../../packages/embedding-bedrock/src/provider.js";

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

  it("rejects character and UTF-8 byte overflow before InvokeModel", async () => {
    let calls = 0;
    const provider = new BedrockTitanEmbeddingProvider(() => {
      calls += 1;
      return Promise.resolve({ body: new Uint8Array() });
    });

    await expect(provider.embed("x".repeat(TITAN_MAX_REVIEWED_INPUT_CHARACTERS + 1))).rejects.toThrow("reviewed Titan limit");
    await expect(provider.embed("€".repeat(Math.floor(TITAN_MAX_REVIEWED_INPUT_BYTES / 3) + 1))).rejects.toThrow("reviewed Titan limit");
    expect(calls).toBe(0);
  });
});

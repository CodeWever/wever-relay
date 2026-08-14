import type { InvokeModelCommandInput } from "@aws-sdk/client-bedrock-runtime";
import type { EmbeddingProvider } from "../../core/src/types.js";

export const TITAN_EMBEDDINGS_MODEL_ID = "amazon.titan-embed-text-v1";
export const TITAN_EMBEDDINGS_DIMENSION = 1536;

export type BedrockInvoke = (input: InvokeModelCommandInput) => Promise<{ body?: Uint8Array }>;

export class BedrockTitanEmbeddingProvider implements EmbeddingProvider {
  readonly name = TITAN_EMBEDDINGS_MODEL_ID;
  readonly dimension = TITAN_EMBEDDINGS_DIMENSION;

  constructor(private readonly invoke: BedrockInvoke) {}

  async embed(text: string): Promise<readonly number[]> {
    const inputText = text.trim();
    if (inputText.length === 0) throw new Error("Embedding input must not be empty");

    const response = await this.invoke({
      modelId: TITAN_EMBEDDINGS_MODEL_ID,
      contentType: "application/json",
      accept: "application/json",
      body: new TextEncoder().encode(JSON.stringify({ inputText }))
    });
    if (response.body === undefined) throw new Error("Amazon Bedrock returned an empty embedding response");

    const parsed: unknown = JSON.parse(new TextDecoder().decode(response.body));
    if (!isObject(parsed) || !isFiniteNumberArray(parsed.embedding)) throw new Error("Amazon Bedrock returned an invalid embedding response");
    const embedding = parsed.embedding;
    if (embedding.length !== this.dimension) {
      throw new Error(`Amazon Bedrock must return exactly ${this.dimension} finite embedding values`);
    }
    return embedding;
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isFiniteNumberArray(value: unknown): value is number[] {
  return Array.isArray(value) && value.every((item: unknown) => typeof item === "number" && Number.isFinite(item));
}

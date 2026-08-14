import type { APIGatewayProxyEvent, APIGatewayProxyResult, Context } from "aws-lambda";
import type { ProductionHandoffInput, ProductionHandoffResult } from "../../../packages/production/src/types.js";
import { HandoffInputError } from "../../../packages/production/src/workflow.js";
import { getProductionWorkflow } from "./runtime.js";

export interface HandoffWorkflow {
  execute(input: ProductionHandoffInput): Promise<ProductionHandoffResult>;
}

export type WorkflowLoader = () => Promise<HandoffWorkflow>;

export function createHandler(loadWorkflow: WorkflowLoader = getProductionWorkflow) {
  return async (event: APIGatewayProxyEvent, context: Context): Promise<APIGatewayProxyResult> => {
    context.callbackWaitsForEmptyEventLoop = false;
    if (event.httpMethod !== "POST" || event.path !== "/handoffs") return response(404, { error: "Not found" });
    try {
      const input = parseBody(event);
      const result = await (await loadWorkflow()).execute(input);
      return response(result.replayed ? 200 : 201, result);
    } catch (error) {
      if (error instanceof HandoffInputError || error instanceof SyntaxError) return response(400, { error: error.message });
      console.error("Production handoff failed", { errorName: error instanceof Error ? error.name : "UnknownError" });
      return response(500, { error: "The handoff could not be completed" });
    }
  };
}

export const handler = createHandler();

function parseBody(event: APIGatewayProxyEvent): ProductionHandoffInput {
  if (event.body === null) throw new HandoffInputError("Request body is required");
  const body = event.isBase64Encoded ? Buffer.from(event.body, "base64").toString("utf8") : event.body;
  const parsed: unknown = JSON.parse(body);
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) throw new HandoffInputError("Request body must be a JSON object");
  return parsed as unknown as ProductionHandoffInput;
}

function response(statusCode: number, body: unknown): APIGatewayProxyResult {
  return {
    statusCode,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
    body: JSON.stringify(body)
  };
}

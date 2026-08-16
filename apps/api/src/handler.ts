import type { APIGatewayProxyEvent, APIGatewayProxyResult, Context } from "aws-lambda";
import type { ProductionHandoffInput, ProductionHandoffResult } from "../../../packages/production/src/types.js";
import { atWorkflowStage, sanitizeWorkflowError } from "../../../packages/production/src/diagnostics.js";
import { HandoffInputError } from "../../../packages/production/src/workflow.js";
import { buildDemoHandoffInput, buildDemoResult, DEMO_HTML, DEMO_MAX_BODY_BYTES, type DemoRunInput } from "./demo.js";
import { getProductionWorkflow } from "./runtime.js";

export interface HandoffWorkflow {
  execute(input: ProductionHandoffInput): Promise<ProductionHandoffResult>;
}

export type WorkflowLoader = () => Promise<HandoffWorkflow>;
export type DemoResultBuilder = (slot: number, result: ProductionHandoffResult) => unknown;

export function createHandler(loadWorkflow: WorkflowLoader = getProductionWorkflow, buildResult: DemoResultBuilder = buildDemoResult) {
  return async (event: APIGatewayProxyEvent, context: Context): Promise<APIGatewayProxyResult> => {
    context.callbackWaitsForEmptyEventLoop = false;
    if (event.httpMethod === "GET" && event.path === "/demo") return htmlResponse(DEMO_HTML);
    if (event.httpMethod !== "POST" || (event.path !== "/handoffs" && event.path !== "/demo/run")) return response(404, { error: "Not found" });
    try {
      const demoRun = event.path === "/demo/run";
      const demoInput = demoRun ? parseDemoBody(event) : undefined;
      const input = demoInput === undefined ? parseProductionBody(event) : buildDemoHandoffInput(demoInput.slot);
      const result = await (await loadWorkflow()).execute(input);
      return await atWorkflowStage("response_construction", () =>
        response(result.replayed ? 200 : 201, demoInput === undefined ? result : buildResult(demoInput.slot, result))
      );
    } catch (error) {
      if (error instanceof HandoffInputError || error instanceof SyntaxError) return response(400, { error: error.message });
      console.error("Relay request failed", sanitizeWorkflowError(error, "response_construction"));
      return response(500, { error: "The handoff could not be completed" });
    }
  };
}

export const handler = createHandler();

function parseProductionBody(event: APIGatewayProxyEvent): ProductionHandoffInput {
  if (event.body === null) throw new HandoffInputError("Request body is required");
  const body = decodeBody(event);
  const parsed: unknown = JSON.parse(body);
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) throw new HandoffInputError("Request body must be a JSON object");
  return parsed as unknown as ProductionHandoffInput;
}

function parseDemoBody(event: APIGatewayProxyEvent): DemoRunInput {
  const contentType = header(event, "content-type");
  if (contentType?.trim().toLowerCase() !== "application/json") throw new HandoffInputError("Content-Type must be application/json");
  if (event.body === null) throw new HandoffInputError("Request body is required");
  const body = decodeBody(event);
  if (Buffer.byteLength(body, "utf8") > DEMO_MAX_BODY_BYTES) throw new HandoffInputError(`Request body must not exceed ${DEMO_MAX_BODY_BYTES} bytes`);
  const parsed: unknown = JSON.parse(body);
  if (!isObject(parsed) || Array.isArray(parsed)) throw new HandoffInputError("Request body must be a JSON object");
  const keys = Object.keys(parsed);
  if (keys.length !== 1 || keys[0] !== "slot") throw new HandoffInputError("Request body must contain only slot");
  if (typeof parsed.slot !== "number" || !Number.isInteger(parsed.slot) || parsed.slot < 1 || parsed.slot > 100) throw new HandoffInputError("slot must be an integer from 1 through 100");
  return { slot: parsed.slot };
}

function decodeBody(event: APIGatewayProxyEvent): string {
  if (event.body === null) throw new HandoffInputError("Request body is required");
  return event.isBase64Encoded ? Buffer.from(event.body, "base64").toString("utf8") : event.body;
}

function header(event: APIGatewayProxyEvent, requestedName: string): string | undefined {
  for (const [name, value] of Object.entries(event.headers)) if (name.toLowerCase() === requestedName && value !== undefined) return value;
  return undefined;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function response(statusCode: number, body: unknown): APIGatewayProxyResult {
  return {
    statusCode,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
    body: JSON.stringify(body)
  };
}

function htmlResponse(body: string): APIGatewayProxyResult {
  return {
    statusCode: 200,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'",
      "referrer-policy": "no-referrer",
      "x-content-type-options": "nosniff"
    },
    body
  };
}

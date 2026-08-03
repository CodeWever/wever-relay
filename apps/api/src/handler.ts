import type { APIGatewayProxyResultV2 } from "aws-lambda";

export function handler(): Promise<APIGatewayProxyResultV2> {
  return Promise.resolve({
    statusCode: 501,
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ error: "Cloud persistence is not connected in the private foundation." })
  });
}

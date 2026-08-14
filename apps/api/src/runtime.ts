import { BedrockRuntimeClient, InvokeModelCommand } from "@aws-sdk/client-bedrock-runtime";
import { GetParameterCommand, SSMClient } from "@aws-sdk/client-ssm";
import { Pool } from "pg";
import { BedrockTitanEmbeddingProvider } from "../../../packages/embedding-bedrock/src/provider.js";
import { CockroachDatabase } from "../../../packages/persistence-cockroach/src/database.js";
import { CockroachRelayRepository } from "../../../packages/persistence-cockroach/src/handoff.js";
import { ProductionHandoffService } from "../../../packages/production/src/workflow.js";

let workflowPromise: Promise<ProductionHandoffService> | undefined;

export function getProductionWorkflow(): Promise<ProductionHandoffService> {
  workflowPromise ??= buildProductionWorkflow();
  return workflowPromise;
}

async function buildProductionWorkflow(): Promise<ProductionHandoffService> {
  const region = requireEnvironment("AWS_REGION");
  const parameterName = requireEnvironment("DATABASE_URL_PARAMETER_NAME");
  const ssm = new SSMClient({ region });
  const parameter = await ssm.send(new GetParameterCommand({ Name: parameterName, WithDecryption: true }));
  const databaseUrl = parameter.Parameter?.Value;
  if (databaseUrl === undefined || databaseUrl.length === 0) throw new Error("The CockroachDB connection parameter is empty");

  const pool = new Pool({
    connectionString: databaseUrl,
    application_name: "wever-relay-lambda",
    max: 4,
    connectionTimeoutMillis: 5_000,
    idleTimeoutMillis: 10_000
  });
  const bedrock = new BedrockRuntimeClient({ region });
  const embeddings = new BedrockTitanEmbeddingProvider((input) => bedrock.send(new InvokeModelCommand(input)));
  const retrievalLimit = parseRetrievalLimit(process.env.RETRIEVAL_LIMIT);
  const repository = new CockroachRelayRepository(new CockroachDatabase(pool), retrievalLimit);
  return new ProductionHandoffService(repository, embeddings);
}

function requireEnvironment(name: string): string {
  const value = process.env[name];
  if (value === undefined || value.trim().length === 0) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

function parseRetrievalLimit(value: string | undefined): number {
  if (value === undefined) return 20;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 100) throw new Error("RETRIEVAL_LIMIT must be an integer between 1 and 100");
  return parsed;
}

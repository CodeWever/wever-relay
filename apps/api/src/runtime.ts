import { BedrockRuntimeClient, InvokeModelCommand } from "@aws-sdk/client-bedrock-runtime";
import { GetParameterCommand, SSMClient } from "@aws-sdk/client-ssm";
import { Pool } from "pg";
import { BedrockTitanEmbeddingProvider } from "../../../packages/embedding-bedrock/src/provider.js";
import { CockroachDatabase } from "../../../packages/persistence-cockroach/src/database.js";
import { CockroachRelayRepository } from "../../../packages/persistence-cockroach/src/handoff.js";
import { atWorkflowStage } from "../../../packages/production/src/diagnostics.js";
import { ProductionHandoffService } from "../../../packages/production/src/workflow.js";
import type { EmbeddingProvider } from "../../../packages/core/src/types.js";
import type { TransactionalDatabase } from "../../../packages/persistence-cockroach/src/database.js";

let workflowPromise: Promise<ProductionHandoffService> | undefined;

export function getProductionWorkflow(): Promise<ProductionHandoffService> {
  workflowPromise ??= buildProductionWorkflow();
  return workflowPromise;
}

export interface ProductionRuntimeOverrides {
  environment?: Readonly<Record<string, string | undefined>>;
  loadParameter?: (region: string, parameterName: string) => Promise<string | undefined>;
  createDatabase?: (databaseUrl: string) => TransactionalDatabase;
  createEmbeddings?: (region: string) => EmbeddingProvider;
}

export async function buildProductionWorkflow(overrides: ProductionRuntimeOverrides = {}): Promise<ProductionHandoffService> {
  const environment = overrides.environment ?? process.env;
  const configuration = await atWorkflowStage("runtime_configuration", () => ({
    region: requireEnvironment("AWS_REGION", environment),
    parameterName: requireEnvironment("DATABASE_URL_PARAMETER_NAME", environment),
    retrievalLimit: parseRetrievalLimit(environment.RETRIEVAL_LIMIT)
  }));
  const databaseUrl = await atWorkflowStage("ssm_parameter_load", async () => {
    const value = overrides.loadParameter === undefined
      ? await loadDatabaseUrlParameter(configuration.region, configuration.parameterName)
      : await overrides.loadParameter(configuration.region, configuration.parameterName);
    if (value === undefined || value.length === 0) throw new Error("The CockroachDB connection parameter is empty");
    return value;
  });

  return atWorkflowStage("database_initialization", () => {
    const database = overrides.createDatabase?.(databaseUrl) ?? createCockroachDatabase(databaseUrl);
    const embeddings = overrides.createEmbeddings?.(configuration.region) ?? createBedrockEmbeddings(configuration.region);
    const repository = new CockroachRelayRepository(database, configuration.retrievalLimit);
    return new ProductionHandoffService(repository, embeddings);
  });
}

async function loadDatabaseUrlParameter(region: string, parameterName: string): Promise<string | undefined> {
  const ssm = new SSMClient({ region });
  const parameter = await ssm.send(new GetParameterCommand({ Name: parameterName, WithDecryption: true }));
  return parameter.Parameter?.Value;
}

function createCockroachDatabase(databaseUrl: string): TransactionalDatabase {
  return new CockroachDatabase(new Pool({
    connectionString: databaseUrl,
    application_name: "wever-relay-lambda",
    max: 4,
    connectionTimeoutMillis: 5_000,
    idleTimeoutMillis: 10_000
  }));
}

function createBedrockEmbeddings(region: string): EmbeddingProvider {
  const bedrock = new BedrockRuntimeClient({ region });
  return new BedrockTitanEmbeddingProvider((input) => bedrock.send(new InvokeModelCommand(input)));
}

function requireEnvironment(name: string, environment: Readonly<Record<string, string | undefined>>): string {
  const value = environment[name];
  if (value === undefined || value.trim().length === 0) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

function parseRetrievalLimit(value: string | undefined): number {
  if (value === undefined) return 20;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 100) throw new Error("RETRIEVAL_LIMIT must be an integer between 1 and 100");
  return parsed;
}

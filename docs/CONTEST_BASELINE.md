# Contest baseline

Verified against official sources on August 2, 2026.

## Dates

- Submission period: June 30, 2026 at 10:00 AM Eastern through August 18, 2026 at 5:00 PM Eastern.
- Judging period: August 19, 2026 at 10:00 AM Eastern through September 15, 2026 at 5:00 PM Eastern.
- Winners announced: on or around September 21, 2026 at 3:00 PM Eastern.

Wever Relay began as a standalone project during the submission period on August 2, 2026. It incorporates no pre-existing application code.

## Required product and submission

The submission must be a newly created agentic application using CockroachDB as a meaningful persistent memory layer and deployed on AWS. All required integrations must be meaningful, not merely initialized. It must use at least two eligible CockroachDB tools and at least one AWS service. The project must install and run consistently as depicted.

Submission requires a public open-source repository with source, dependencies, configuration examples, setup and run instructions, and a visible open-source license; a functional public demo URL; an English product description; and a publicly visible YouTube or Vimeo demonstration video shorter than three minutes. The video must show the running project and the CockroachDB memory layer at work. Tool and service usage must be identified and explained.

Testing access must be available free of charge through a website, functioning demo, or test build through the judging period. If private, testing instructions must include credentials. Judges may decide based only on submitted text, images, and video.

## Selected meaningful integrations

- CockroachDB Cloud Managed MCP Server: the receiving agent will use a single-cluster, narrowly permissioned MCP connection to inspect grounded Relay memory and provenance during the visible handoff workflow.
- CockroachDB Distributed Vector Indexing: project-prefixed cosine retrieval will select semantically relevant active memories without a separate vector database.
- AWS Lambda: the API will capture memory, retrieve context, build packets, acknowledge handoffs, and record audit events.
- Amazon Bedrock Titan Embeddings G1: the Lambda workflow will create exactly 1,536-dimension vectors using `amazon.titan-embed-text-v1`.

The schema and Distributed Vector Index are reported live and verified. Lambda, Bedrock, Managed MCP, and the complete real workflow must still perform this visible work before submission. Evidence remains external reference metadata, and S3 is outside the frozen minimum architecture.

## Judging

Stage one is pass or fail for theme fit and reasonable use of required APIs or SDKs. Stage two uses five equally weighted criteria:

1. Agentic Memory Design
2. Technological Implementation
3. Real-World Impact
4. Product Readiness
5. Creativity and Originality

## Official sources

- [Official Devpost rules](https://cockroachdb-ai.devpost.com/rules)
- [CockroachDB Cloud Managed MCP documentation](https://www.cockroachlabs.com/docs/cockroachcloud/connect-to-the-cockroachdb-cloud-mcp-server)
- [CockroachDB vector index documentation](https://www.cockroachlabs.com/docs/stable/vector-indexes)

The official rules control if another page conflicts with this summary.

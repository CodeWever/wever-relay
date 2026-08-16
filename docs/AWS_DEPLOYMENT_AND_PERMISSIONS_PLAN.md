# AWS deployment and permissions plan

Status: historical predeployment plan, updated with the August 16, 2026 checkpoint. The reviewed Lambda, API Gateway routes, judge API key and usage plan, SSM reference, Bedrock integration, and CockroachDB runtime path exist in `us-west-2`. One controlled first-use request and one exact replay passed. Lambda is now disabled with reserved concurrency `0`, so the public demo is not currently available. The sequence below is retained for audit and must not be rerun against the existing deployment. See `SUBMISSION_PROOF.md` for current sanitized evidence.

The production vertical slice uses `us-west-2`, AWS Lambda, REST API Gateway, Amazon Bedrock Titan Embeddings G1, SSM Parameter Store for one encrypted CockroachDB connection URL, and CloudWatch Logs. S3 is explicitly excluded. Deployment uses Lambda's direct ZIP upload API rather than SAM deployment artifact storage.

Production `POST /handoffs` keeps `AWS_IAM`. The separate `GET /demo` page is public, and `POST /demo/run` uses API Gateway `NONE` plus an API key for metering only. The demo accepts one fixed slot and never accepts caller-controlled project or workflow data. Judges receive no AWS credentials.

The exact resources, permissions, secret handling, cost assumptions, controlled validation sequence, and rollback plan are maintained in [PRODUCTION_VERTICAL_SLICE_DEPLOYMENT.md](PRODUCTION_VERTICAL_SLICE_DEPLOYMENT.md).

## Proposed deployment sequence

1. Verify the local commit, tests, build, migration hashes, and live CockroachDB prerequisites.
2. Create and verify the non-admin CockroachDB runtime identity and reviewed grants.
3. Create `/wever-relay/database-url` as an SSM SecureString through an approved secret workflow.
4. Confirm `amazon.titan-embed-text-v1` access in `us-west-2`.
5. Build and hash the direct-upload Lambda ZIP locally.
6. Render the runtime, exact-ID steady-state deployer, production caller, and temporary API bootstrap policies without committing them.
7. Review every ordered AWS API mutation, IAM action, region, name, route authorization, usage plan, quota, reserved concurrency setting, replacement behavior, and cost exposure.
8. Obtain explicit approval before creating any resource.
9. Run the sanitized Lambda-to-Bedrock-to-CockroachDB golden path and capture redacted evidence.

## Proposed deployer policies

`infra/wever-relay-deployer-policy.template.json` is not attached. It contains account, API, API key, and usage plan placeholders. After rendering, it is limited to the exact Relay Lambda, log group, IAM role, REST API, API key, and usage plan. It includes only read, set, and delete actions for function concurrency and does not include `lambda:TagResource`.

`infra/wever-relay-api-bootstrap-policy.template.json` is a separate temporary policy for the three collection-level API Gateway creates whose IDs cannot exist yet. It allows only `apigateway:POST` on `/restapis`, `/apikeys`, and `/usageplans`. The limitation cannot be made name-scoped in IAM. Attach it only for those creates, capture the IDs, render steady state, and detach bootstrap immediately.

The deployer proposal includes no S3, CloudFormation, database, CockroachDB, secret-value retrieval, Bedrock invocation, billing, organization, AWS access-key, IAM user, or unrelated-service permission.

The Lambda execution role is created directly from the reviewed trust and runtime policy files. It receives only log-stream writes, one SSM parameter read, and one Bedrock model invocation permission. An IAM Access Analyzer review remains mandatory before attachment.

The local review mirror and `infra/deployment-modes.json` define two modes. Standard mode requires reserved concurrency 2 and a per-API usage plan with rate 2 requests per second, burst 2, and quota 300 per month. Reduced-account fallback is permitted only when the live account concurrency quota equals 10; it omits positive function reserved concurrency and requires rate 1, burst 1, and quota 250 per month. The account-wide fallback ceiling permits as many as 10 concurrent executions. API Gateway documents usage throttles and quotas as best effort, so fallback is weaker than reserved concurrency 2. Fixed slots and completed replay bound legitimate successful first-run work, while concurrent initial attempts and failed transactions can still add limited work. Immediate disable sets function reserved concurrency to 0, which pauses all three routes. Restore fallback with `delete-function-concurrency` only after re-verifying the exact account quota of 10, and disable the demo immediately after judging.

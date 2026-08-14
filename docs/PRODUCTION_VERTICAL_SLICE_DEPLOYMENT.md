# Production vertical slice deployment proposal

Status: local implementation only on August 14, 2026. Nothing in this document was deployed or applied to CockroachDB or AWS.

## Frozen scope

The controlled slice exposes one IAM-authenticated `POST /handoffs` Lambda operation. It uses Amazon Titan Embeddings G1 through Bedrock, persists the complete handoff in CockroachDB, performs project-prefixed cosine retrieval through the existing vector query path, creates the continuation packet, records acknowledgment, and appends four audit events.

Evidence is accepted only as externally managed reference metadata containing URI, media type, SHA-256, and optional byte length. No evidence bytes are uploaded. S3 is not part of this slice.

Managed MCP remains a separate, read-only operator configuration. It must use a distinct identity and visibly verify the packet and citation rows after controlled deployment.

## Exact proposed AWS change set

The reviewed change set creates the following resources in `us-west-2`:

1. REST API Gateway API `wever-relay-api`, stage `demo`, with AWS IAM authorization required by default.
2. Arm64 Lambda function `wever-relay-api`, Node.js 22, 512 MB, 60-second timeout.
3. IAM execution role `wever-relay-lambda-runtime` with the trust and inline runtime policies under `infra/`.
4. CloudWatch log group `/aws/lambda/wever-relay-api` with 30-day retention.
5. Lambda permission allowing only the created API Gateway API to invoke the function.

The template creates no S3 bucket, VPC, NAT gateway, database, CockroachDB object, user, secret, KMS key, DNS record, public website, or Managed MCP connection.

`infra/template.yaml` is a local resource-definition mirror for review and local SAM validation. It is not the approved deployment transport. Normal SAM deployment uploads artifacts through S3, so it is excluded from this no-S3 slice.

Build the directly uploadable ZIP locally with:

```sh
npm run package:lambda
```

The resulting ignored artifact is `.aws-sam/local/relay-lambda.zip`, containing `handler.mjs` at the archive root. An authorized deployer must review the artifact hash and then perform this exact ordered set of AWS API mutations, with `<ACCOUNT_ID>`, `<API_ID>`, `<ROOT_RESOURCE_ID>`, and `<HANDOFF_RESOURCE_ID>` replaced by values from the approved account and created API:

1. `iam:CreateRole` for `wever-relay-lambda-runtime` using `infra/wever-relay-lambda-trust-policy.json`.
2. `iam:PutRolePolicy` named `wever-relay-lambda-runtime` using a reviewed rendering of `infra/wever-relay-lambda-runtime-policy.template.json`.
3. `logs:CreateLogGroup` for `/aws/lambda/wever-relay-api`, then `logs:PutRetentionPolicy` with 30 days.
4. `lambda:CreateFunction` named `wever-relay-api`, with direct `ZipFile` upload from `.aws-sam/local/relay-lambda.zip`, handler `handler.handler`, runtime `nodejs22.x`, architecture `arm64`, role `arn:aws:iam::<ACCOUNT_ID>:role/wever-relay-lambda-runtime`, 512 MB memory, 60-second timeout, and environment values `DATABASE_URL_PARAMETER_NAME=/wever-relay/database-url` and `RETRIEVAL_LIMIT=20`.
5. `apigateway:POST /restapis` with name `wever-relay-api` and endpoint type `REGIONAL`.
6. Read the new API root resource ID, then `apigateway:POST /restapis/<API_ID>/resources/<ROOT_RESOURCE_ID>` with path part `handoffs`.
7. `apigateway:PUT /restapis/<API_ID>/resources/<HANDOFF_RESOURCE_ID>/methods/POST` with authorization type `AWS_IAM` and no API key requirement.
8. `apigateway:PUT /restapis/<API_ID>/resources/<HANDOFF_RESOURCE_ID>/methods/POST/integration` with type `AWS_PROXY`, integration HTTP method `POST`, and URI `arn:aws:apigateway:us-west-2:lambda:path/2015-03-31/functions/arn:aws:lambda:us-west-2:<ACCOUNT_ID>:function:wever-relay-api/invocations`.
9. `lambda:AddPermission` on `wever-relay-api` for principal `apigateway.amazonaws.com`, action `lambda:InvokeFunction`, and source ARN `arn:aws:execute-api:us-west-2:<ACCOUNT_ID>:<API_ID>/*/POST/handoffs`.
10. `apigateway:POST /restapis/<API_ID>/deployments` with stage name `demo`.

No CloudFormation, S3, ECR, VPC, NAT, DNS, or public website resource is part of this change set. The endpoint is internet-addressable after creation but is not anonymously invocable because the method requires AWS Signature Version 4 credentials with `execute-api:Invoke` permission.

## Runtime IAM permissions

The Lambda execution role needs exactly the permissions in `infra/wever-relay-lambda-runtime-policy.template.json`:

- `logs:CreateLogStream` and `logs:PutLogEvents` on only `/aws/lambda/wever-relay-api` streams.
- `ssm:GetParameter` on only `arn:aws:ssm:us-west-2:<account-id>:parameter/wever-relay/database-url`.
- `bedrock:InvokeModel` on only `arn:aws:bedrock:us-west-2::foundation-model/amazon.titan-embed-text-v1`.

If the SecureString uses a customer-managed KMS key, add `kms:Decrypt` on only that key. No KMS permission is proposed when the AWS-managed SSM key is used.

The approved caller needs the policy in `infra/wever-relay-api-caller-policy.template.json`, rendered with the approved account and API IDs. It grants `execute-api:Invoke` on only the deployed `POST /demo/handoffs` method ARN. No anonymous invocation is proposed.

The proposed deployment operator policy is `infra/wever-relay-deployer-policy.template.json`. It is limited to Relay-prefixed IAM and Lambda resources, the Relay log group, and the API Gateway regional control plane. It has no SSM secret-value, Bedrock invocation, S3, CloudFormation, billing, organization, access-key, IAM-user, or unrelated-service permission.

## CockroachDB identity and grants proposal

An authorized operator must create a non-admin LOGIN identity named `wever_relay_app` through an approved secret process. Do not put its password or connection URL in Git, shell history, CloudFormation parameters, or logs.

After identity creation, confirm SHA-256 `098a8cc064d6fc4085a127adec5e9d3b46f95fbd5ac443f9f4b7e013cc8c87b0` and separately apply `migrations/0003_runtime_grants.sql`. The proposal grants:

- Database connection, public-schema usage, and Relay enum usage.
- Insert access to the thirteen Relay tables.
- Select access only for evidence de-duplication, idempotency recovery, and active semantic retrieval.
- Update access only to `work_sessions` and `continuation_requests` for their documented lifecycle transitions.
- No delete, DDL, cluster-setting, role-management, ownership, grant-option, or admin privilege.

The identity and grants must be catalog-verified before Lambda receives its connection parameter.

## Secret and configuration requirements

An authorized secrets operator must separately create one external SSM SecureString before deployment:

- Name: `/wever-relay/database-url`
- Value: the `wever_relay_app` CockroachDB PostgreSQL connection URL
- Required transport: TLS verification enabled, using the CockroachDB-provided connection parameters

Lambda receives only the parameter name. It retrieves and decrypts the URL once per warm execution environment. Bedrock uses the Lambda execution role, so no Bedrock API key is stored.

The secrets operator needs `ssm:PutParameter` on only `arn:aws:ssm:us-west-2:<account-id>:parameter/wever-relay/database-url`. The deployment operator and application caller do not need secret read or write access. If the secrets operator verifies the stored value, that separate human identity also needs `ssm:GetParameter` with decryption on the same ARN. Never place the value in a command line or committed file.

Required environment configuration:

- AWS region: `us-west-2`
- `DATABASE_URL_PARAMETER_NAME=/wever-relay/database-url`
- `RETRIEVAL_LIMIT=20`, permitted range 1 through 100
- Bedrock model is fixed in code to `amazon.titan-embed-text-v1`

Amazon documents Titan Embeddings G1 as available in `us-west-2`, accepting `inputText` and returning a 1,536-float embedding. Deployment approval must reconfirm model access in the target account.

## Budgetary cost estimate

Assumptions for 1,000 demo handoffs per month:

- Eight embedding calls per handoff, seven memories plus one goal
- Average 250 input tokens per embedding, for 2 million embedded tokens monthly
- Average Lambda duration of 10 seconds at 512 MB
- Small JSON API responses and less than 10 MB of logs

Estimated AWS cost before free-tier credits:

- Titan Embeddings G1: about `$0.20` at the published `$0.10` per million input tokens.
- Lambda duration: about `$0.08` for 5,000 GB-seconds, plus a negligible request charge.
- REST API Gateway: about `$0.004` for 1,000 requests at the first-tier per-request rate.
- CloudWatch Logs and standard SSM Parameter Store use: expected below `$0.02` at this volume.
- Estimated AWS total: approximately `$0.30` per month.

This estimate excludes the existing CockroachDB service, taxes, data transfer, customer-managed KMS charges, support plans, and any usage above the assumptions. Recalculate with the AWS Pricing Calculator immediately before approval. Bedrock pricing reference: <https://aws.amazon.com/bedrock/pricing/>.

## Controlled validation sequence

1. Verify the committed artifact, migration hashes, and clean working tree.
2. Verify the live `memory_embeddings_project_cosine_idx` and successful schema-change jobs without altering them.
3. Create and verify the CockroachDB runtime identity and proposed grants.
4. Create the SSM SecureString through an approved secret channel.
5. Confirm Titan G1 access in `us-west-2` using the exact model ARN.
6. Build and hash `.aws-sam/local/relay-lambda.zip`; verify its root contains only `handler.mjs`.
7. Render and review all three IAM policy templates, then review every mutation in the direct ZIP change set above.
8. Obtain explicit approval, execute the ordered resource creation, and invoke the IAM-protected endpoint with sanitized data.
9. Capture `EXPLAIN` evidence that the exact production retrieval query uses `memory_embeddings_project_cosine_idx` with an exact project prefix.
10. Verify all persisted rows, citations, acknowledgment, audit events, Bedrock vector length, and project isolation.
11. Configure the separate read-only Managed MCP identity and visibly compare its results with the packet.

## Rollback plan

Before execution, rollback is simply to discard the ZIP and policy renderings.

After a failed or rejected application test:

1. Disable further calls by removing the caller's `execute-api:Invoke` permission or disabling the API stage.
2. Preserve logs and redacted identifiers needed for diagnosis.
3. Delete the API stage and REST API, remove the Lambda resource policy statement, delete the Lambda function, delete the role's inline policy and role, in that order.
4. Retain the log group until evidence review completes; any later deletion requires separate approval.
5. Do not delete the SSM parameter, CockroachDB identity, schema, vector index, or application rows automatically.
6. Revoke the runtime identity's LOGIN ability if connection compromise is suspected, then rotate the SSM SecureString through the approved secret process.
7. Any sanitized test-row cleanup requires a separate reviewed SQL transaction scoped to the recorded project ID.

There is no automatic rollback of already committed CockroachDB application data. No deployment may claim success until a real Lambda-to-Bedrock-to-CockroachDB handoff and Managed MCP verification both pass.

## Official references

- Amazon Titan G1 model card: <https://docs.aws.amazon.com/bedrock/latest/userguide/model-card-amazon-titan-embeddings-g1---text.html>
- Titan request and response format: <https://docs.aws.amazon.com/bedrock/latest/userguide/model-parameters-titan-embed-text.html>
- Bedrock `InvokeModel`: <https://docs.aws.amazon.com/bedrock/latest/APIReference/API_runtime_InvokeModel.html>
- CockroachDB Node.js `pg` driver guidance: <https://www.cockroachlabs.com/docs/v26.2/build-a-nodejs-app-with-cockroachdb>
- CockroachDB transaction retries: <https://www.cockroachlabs.com/docs/v26.2/advanced-client-side-transaction-retries>

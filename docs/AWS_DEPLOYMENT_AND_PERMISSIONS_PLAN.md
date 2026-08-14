# AWS deployment and permissions plan

Status: proposed only. No AWS resource, credential, key, user, role, policy attachment, change set, or deployment was created or changed.

The production vertical slice uses `us-west-2`, AWS Lambda, REST API Gateway with IAM authorization, Amazon Bedrock Titan Embeddings G1, SSM Parameter Store for one encrypted CockroachDB connection URL, and CloudWatch Logs. S3 is explicitly excluded. Deployment uses Lambda's direct ZIP upload API rather than SAM deployment artifact storage.

The exact resources, permissions, secret handling, cost assumptions, controlled validation sequence, and rollback plan are maintained in [PRODUCTION_VERTICAL_SLICE_DEPLOYMENT.md](PRODUCTION_VERTICAL_SLICE_DEPLOYMENT.md).

## Proposed deployment sequence

1. Verify the local commit, tests, build, migration hashes, and live CockroachDB prerequisites.
2. Create and verify the non-admin CockroachDB runtime identity and reviewed grants.
3. Create `/wever-relay/database-url` as an SSM SecureString through an approved secret workflow.
4. Confirm `amazon.titan-embed-text-v1` access in `us-west-2`.
5. Build and hash the direct-upload Lambda ZIP locally.
6. Render the account-specific runtime, deployer, and caller policies without committing them.
7. Review every ordered AWS API mutation, IAM action, region, name, replacement behavior, and estimated cost.
8. Obtain explicit approval before creating any resource.
9. Run the sanitized Lambda-to-Bedrock-to-CockroachDB golden path and capture redacted evidence.

## Proposed deployer policy

`infra/wever-relay-deployer-policy.template.json` is not attached. It contains an `${AWS_ACCOUNT_ID}` placeholder and is limited to Relay-prefixed Lambda functions, log groups, API Gateway control-plane operations, and Relay-prefixed IAM roles.

The deployer proposal includes no S3, CloudFormation, database, CockroachDB, secret-value retrieval, billing, organization, access-key, IAM user, or unrelated-service permission. API Gateway creation cannot be name-prefixed in its ARN, so the exact ordered API operations and post-create resource IDs are the required scope control for that API control-plane permission.

The Lambda execution role is created directly from the reviewed trust and runtime policy files. It receives only log-stream writes, one SSM parameter read, and one Bedrock model invocation permission. An IAM Access Analyzer review remains mandatory before attachment.

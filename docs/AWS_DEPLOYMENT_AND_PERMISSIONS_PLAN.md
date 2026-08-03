# AWS deployment and permissions plan

Status: proposed only. No AWS resource, credential, key, user, role, policy attachment, or deployment was created or changed.

The target region is `us-west-2`. Every owned resource name starts with `wever-relay`. `infra/template.yaml` proposes API Gateway, a Lambda function, an encrypted and versioned S3 evidence bucket with Object Lock, and a retained CloudWatch log group. The database connection is referenced by parameter name and is not present in the template.

## Deployment sequence for a later authorized session

1. Review and tighten the templates with the actual account ID substituted locally without committing it.
2. Create a dedicated Lambda execution role and encrypted database parameter through an approved secret-handling process.
3. Validate and package the SAM template.
4. Review the CloudFormation change set before execution.
5. Deploy to `us-west-2`, then run smoke, isolation, evidence-integrity, rollback, and cost checks.
6. Record resource identifiers without recording secrets.

Object Lock must be decided before bucket creation because enabling it later has operational constraints. Governance retention is proposed for recoverable immutability. A final retention policy needs an explicit product and privacy decision.

## Proposed deployer policy

`infra/wever-relay-deployer-policy.template.json` is not attached. It uses an `${AWS_ACCOUNT_ID}` placeholder and limits regional resources to `us-west-2` and Relay prefixes where AWS ARN semantics allow it.

- CloudFormation stack actions: create, inspect, update, and delete only `wever-relay-*` stacks.
- Lambda actions: manage only `wever-relay-*` functions produced by the stack.
- S3 bucket configuration and object actions: create the Relay evidence bucket, apply encryption, versioning, public access blocking, Object Lock and lifecycle controls, and support later evidence verification. Object deletion is included for stack and test cleanup, while Object Lock still governs retained versions.
- CloudWatch Logs actions: create, inspect, retain, and remove only Relay Lambda log groups.
- API Gateway actions: CloudFormation needs control-plane calls. API Gateway resource ARNs do not support name-prefix scoping at creation, so this is the broadest statement and must be controlled with a reviewed Relay-only change set.
- `iam:PassRole`: pass only `wever-relay-*` roles and only to Lambda.
- IAM role actions: allow CloudFormation to create and maintain only Relay execution roles and inline policies. No user, access-key, group, or organization permissions are included.
- SSM read: obtain only `/wever-relay/*` parameter metadata or runtime values. The deployer does not get permission to create or overwrite secrets.

The policy intentionally omits `AdministratorAccess`, account-wide resource wildcards, access-key management, user management, billing, organizations, CockroachDB access, and services unrelated to Relay. Before attachment, AWS IAM Access Analyzer and a dry-run change-set review should identify any required CloudFormation support actions that are missing. The policy is a proposal, not a verified deployable permission set.

## Runtime permissions

The Lambda template proposes read access to one database parameter and CRUD access to its Relay evidence bucket. Production should narrow S3 object access to a project-key convention, add KMS permissions only if customer-managed keys are selected, and separate write and read roles if the demo architecture permits it.

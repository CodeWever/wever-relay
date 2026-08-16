# Production vertical slice deployment proposal

Status: reduced-account fallback checkpoint implemented and locally verified on August 15, 2026. The reviewed IAM role and inline policy, 30-day log group, and inactive Lambda have been created in account `470115905154` in `us-west-2`. API Gateway, its routes and stage, the API key, the usage plan, and the public demo URL do not yet exist. No Lambda, Bedrock, or CockroachDB invocation has occurred through this deployment.

## Frozen access model

The existing `POST /handoffs` operation remains protected by `AWS_IAM`. It accepts the production contract and is for an approved signed caller only.

The judge path is separate:

- `GET /demo` has API Gateway authorization type `NONE` and returns minimal HTML from the same Lambda.
- `POST /demo/run` has authorization type `NONE` and requires an API key for metering. An API key is not represented as strong authentication or authorization.
- The body must be exactly one JSON object with only an integer `slot` from 1 through 100 and no more than 256 UTF-8 bytes.
- The Lambda maps the slot to one committed sanitized seven-memory scenario and fixed project ID. The caller cannot provide a project, actor, goal, memory, evidence, authority, content, or idempotency key.
- Each slot has one deterministic idempotency key. A completed replay is recovered before any Bedrock call.

The HTML keeps the supplied demo key only in the page input and request header. It uses no cookie, browser storage, query parameter, logging, or analytics path. Judges receive no AWS credentials.

Evidence remains externally managed reference metadata. No evidence bytes are uploaded, and S3 remains excluded.

## Proposed AWS resources

The reviewed direct-ZIP change set in `us-west-2` creates only:

1. REST API Gateway API `wever-relay-api` and stage `demo`.
2. API methods `POST /handoffs`, `GET /demo`, and `POST /demo/run` with the access rules above.
3. One generated API key, one usage plan named `wever-relay-judge-demo`, and their association.
4. Arm64 Lambda function `wever-relay-api`, Node.js 22, 512 MB, and a 60-second timeout. Standard mode reserves concurrency 2. Reduced-account fallback omits positive function concurrency only while the live account quota is exactly 10.
5. IAM execution role `wever-relay-lambda-runtime`.
6. CloudWatch log group `/aws/lambda/wever-relay-api` with 30-day retention.
7. Three route-specific Lambda resource-policy statements allowing only the created API to invoke those methods.

The change set creates no S3 bucket, VPC, NAT gateway, ECR repository, database, CockroachDB object, database identity, SSM parameter, KMS key, DNS record, CloudFront distribution, WAF, Managed MCP connection, or repository resource.

`infra/template.yaml` is a local SAM review mirror. It is not the direct deployment transport. `infra/deployment-modes.json` records the same two reviewed modes. Standard mode requires reserved concurrency 2 and uses rate 2, burst 2, and quota 300 per month. Reduced-account fallback is valid only when the verified live account concurrency quota equals 10, omits positive reserved concurrency, and uses rate 1, burst 1, and quota 250 per month. SAM deployment is excluded because its normal artifact flow uses S3.

## Concurrency modes

Standard mode is preferred whenever the applied account concurrency quota is at least 12. It requires:

- function reserved concurrency exactly 2;
- API Gateway rate 2 requests per second;
- API Gateway burst 2;
- usage quota 300 requests per month.

Reduced-account fallback is permitted only while the applied account concurrency quota is exactly 10. It requires:

- no positive function-specific reserved concurrency;
- API Gateway rate 1 request per second;
- API Gateway burst 1;
- usage quota 250 requests per month;
- all fixed-slot, body-size, project-scope, replay, Titan-input, monitoring, and shutdown controls described here.

The fallback leaves the account-wide ceiling at as many as 10 simultaneous Lambda executions. API Gateway usage-plan quotas and throttles are best effort, so this is weaker containment than function reserved concurrency 2. Fixed slots and completed replay checks bound legitimate successful first-run work, but concurrent initial attempts and failed transactions can still add limited Bedrock or database work. Disable the demo immediately after judging.

## Local artifact

Build the direct upload artifact only after all local checks pass:

```sh
npm run package:lambda
shasum -a 256 .aws-sam/local/relay-lambda.zip
unzip -l .aws-sam/local/relay-lambda.zip
```

The ZIP must contain one root-level `handler.mjs` and no source map, credential, environment file, or dependency directory.

## IAM split

`infra/wever-relay-lambda-runtime-policy.template.json` is the runtime policy. It remains limited to log stream writes for the Relay function, `ssm:GetParameter` for `/wever-relay/database-url`, and `bedrock:InvokeModel` for `amazon.titan-embed-text-v1` in `us-west-2`.

`infra/wever-relay-api-bootstrap-policy.template.json` is temporary. API Gateway cannot scope collection-level create calls to an API ID, API key ID, or usage-plan ID that does not exist. The policy therefore allows only `apigateway:POST` on the exact `/restapis`, `/apikeys`, and `/usageplans` collection ARNs. Attach it only for those three creates and remove it immediately after the IDs are captured.

`infra/wever-relay-deployer-policy.template.json` is steady state. Render `${AWS_ACCOUNT_ID}`, `${API_ID}`, `${API_KEY_ID}`, and `${USAGE_PLAN_ID}`. API Gateway operations are then limited to those IDs. Lambda, log, pass-role, and IAM role resources use exact Relay names. `lambda:TagResource` is absent. The only concurrency actions are read, set, and delete reserved concurrency for `wever-relay-api`.

For the initial phase, render unknown API identifiers as deliberately nonmatching values such as `PENDING`. Attach the temporary bootstrap policy alongside that rendering. Replace the values as soon as IDs exist, then detach bootstrap. Do not leave collection-create authority attached.

The production caller policy remains `infra/wever-relay-api-caller-policy.template.json`. It grants only signed invocation of `POST /demo/handoffs`. It is not shared with judges.

## Direct-ZIP mutation runbook

Every numbered phase is a separate approval gate. Replace angle-bracket placeholders only in a protected operator session. No command contains the database URL or demo API-key value.

### Phase 1: identity, log, function, and concurrency

1. Create `wever-relay-lambda-runtime` with `infra/wever-relay-lambda-trust-policy.json`.
2. Put the reviewed runtime inline policy after rendering only `<ACCOUNT_ID>`.
3. Create `/aws/lambda/wever-relay-api` and set retention to 30 days.
4. Create the function by direct ZIP upload. The function is already present at the August 15 checkpoint, so do not recreate or overwrite it during resumption:

```sh
aws lambda create-function --region us-west-2 --function-name wever-relay-api --runtime nodejs22.x --architectures arm64 --handler handler.handler --role arn:aws:iam::<ACCOUNT_ID>:role/wever-relay-lambda-runtime --zip-file fileb://.aws-sam/local/relay-lambda.zip --memory-size 512 --timeout 60 --environment 'Variables={DATABASE_URL_PARAMETER_NAME=/wever-relay/database-url,RETRIEVAL_LIMIT=20}'
```

For standard mode, verify account concurrency is at least 12, then configure and verify exactly 2:

```sh
aws lambda put-function-concurrency --region us-west-2 --function-name wever-relay-api --reserved-concurrent-executions 2
aws lambda get-function-concurrency --region us-west-2 --function-name wever-relay-api
```

For reduced-account fallback, verify account concurrency is exactly 10 and verify that no positive reservation exists. If a reservation is present, remove it and verify again:

```sh
aws lambda get-account-settings --region us-west-2 --query 'AccountLimit.ConcurrentExecutions' --output text
aws lambda get-function-concurrency --region us-west-2 --function-name wever-relay-api
aws lambda delete-function-concurrency --region us-west-2 --function-name wever-relay-api
```

The expected standard result is `ReservedConcurrentExecutions: 2`. The expected fallback results are account concurrency `10` and an empty function-concurrency response. Stop if the live quota has changed, a positive reservation remains in fallback mode, or the function, role, parameter name, region, runtime, architecture, or code hash differs.

### Phase 2: API bootstrap and route construction

Attach the temporary bootstrap policy, then create the REST API:

```sh
aws apigateway create-rest-api --region us-west-2 --name wever-relay-api --endpoint-configuration types=REGIONAL --query id --output text
```

Capture `<API_ID>`, update the steady-state policy, and create resources `handoffs`, `demo`, and child resource `run` under `demo`:

```sh
aws apigateway get-resources --region us-west-2 --rest-api-id <API_ID> --query 'items[?path==`/`].id | [0]' --output text
aws apigateway create-resource --region us-west-2 --rest-api-id <API_ID> --parent-id <ROOT_RESOURCE_ID> --path-part handoffs --query id --output text
aws apigateway create-resource --region us-west-2 --rest-api-id <API_ID> --parent-id <ROOT_RESOURCE_ID> --path-part demo --query id --output text
aws apigateway create-resource --region us-west-2 --rest-api-id <API_ID> --parent-id <DEMO_RESOURCE_ID> --path-part run --query id --output text
```

Capture `<ROOT_RESOURCE_ID>`, `<HANDOFF_RESOURCE_ID>`, `<DEMO_RESOURCE_ID>`, and `<DEMO_RUN_RESOURCE_ID>` from these responses. Configure methods exactly:

```sh
aws apigateway put-method --region us-west-2 --rest-api-id <API_ID> --resource-id <HANDOFF_RESOURCE_ID> --http-method POST --authorization-type AWS_IAM --no-api-key-required
aws apigateway put-method --region us-west-2 --rest-api-id <API_ID> --resource-id <DEMO_RESOURCE_ID> --http-method GET --authorization-type NONE --no-api-key-required
aws apigateway put-method --region us-west-2 --rest-api-id <API_ID> --resource-id <DEMO_RUN_RESOURCE_ID> --http-method POST --authorization-type NONE --api-key-required
```

Add `AWS_PROXY` integrations. API Gateway uses integration HTTP method `POST` for all Lambda proxy integrations, including the browser GET method:

```sh
aws apigateway put-integration --region us-west-2 --rest-api-id <API_ID> --resource-id <HANDOFF_RESOURCE_ID> --http-method POST --type AWS_PROXY --integration-http-method POST --uri arn:aws:apigateway:us-west-2:lambda:path/2015-03-31/functions/arn:aws:lambda:us-west-2:<ACCOUNT_ID>:function:wever-relay-api/invocations
aws apigateway put-integration --region us-west-2 --rest-api-id <API_ID> --resource-id <DEMO_RESOURCE_ID> --http-method GET --type AWS_PROXY --integration-http-method POST --uri arn:aws:apigateway:us-west-2:lambda:path/2015-03-31/functions/arn:aws:lambda:us-west-2:<ACCOUNT_ID>:function:wever-relay-api/invocations
aws apigateway put-integration --region us-west-2 --rest-api-id <API_ID> --resource-id <DEMO_RUN_RESOURCE_ID> --http-method POST --type AWS_PROXY --integration-http-method POST --uri arn:aws:apigateway:us-west-2:lambda:path/2015-03-31/functions/arn:aws:lambda:us-west-2:<ACCOUNT_ID>:function:wever-relay-api/invocations
```

Add three Lambda permissions with distinct statement IDs and exact source ARNs:

```sh
aws lambda add-permission --region us-west-2 --function-name wever-relay-api --statement-id relay-handoffs --action lambda:InvokeFunction --principal apigateway.amazonaws.com --source-arn 'arn:aws:execute-api:us-west-2:<ACCOUNT_ID>:<API_ID>/*/POST/handoffs'
aws lambda add-permission --region us-west-2 --function-name wever-relay-api --statement-id relay-demo-page --action lambda:InvokeFunction --principal apigateway.amazonaws.com --source-arn 'arn:aws:execute-api:us-west-2:<ACCOUNT_ID>:<API_ID>/*/GET/demo'
aws lambda add-permission --region us-west-2 --function-name wever-relay-api --statement-id relay-demo-run --action lambda:InvokeFunction --principal apigateway.amazonaws.com --source-arn 'arn:aws:execute-api:us-west-2:<ACCOUNT_ID>:<API_ID>/*/POST/demo/run'
```

Create the `demo` stage deployment only after all three integrations exist:

```sh
aws apigateway create-deployment --region us-west-2 --rest-api-id <API_ID> --stage-name demo --description 'Wever Relay frozen judge demo'
```

### Phase 3: metering resources

With temporary bootstrap still attached, create an API key without supplying a value and create the usage plan:

```sh
aws apigateway create-api-key --region us-west-2 --name wever-relay-judge-demo --enabled --query id --output text
aws apigateway create-usage-plan --region us-west-2 --name wever-relay-judge-demo --description 'Fixed sanitized judge demo only' --api-stages apiId=<API_ID>,stage=demo --throttle burstLimit=1,rateLimit=1 --quota limit=250,period=MONTH --query id --output text
```

Capture only `<API_KEY_ID>` and `<USAGE_PLAN_ID>`. Render those IDs into the steady-state deployer policy, associate the key, and immediately detach the bootstrap policy:

```sh
aws apigateway create-usage-plan-key --region us-west-2 --usage-plan-id <USAGE_PLAN_ID> --key-id <API_KEY_ID> --key-type API_KEY
```

An approved operator retrieves the generated key value directly into an approved password manager and sends it through a private judging channel. Do not print it in terminal evidence, commit it, place it in a URL, or include it in screenshots or chat.

### Phase 4: controlled proof

1. Confirm unsigned `POST /handoffs` fails and a signed approved call succeeds.
2. Open `https://<API_ID>.execute-api.us-west-2.amazonaws.com/demo/demo` in a clean browser session.
3. Confirm `GET /demo` needs no AWS credentials and contains no credential value.
4. Confirm `POST /demo/run` fails without the API key and accepts only `application/json` with `{"slot":1}` through `{"slot":100}`.
5. Run one unused slot. Capture the returned packet, citations, active memory and IDs, excluded superseded memory, authorized action, acknowledgment, and audit evidence.
6. Run the same slot again. Confirm `replayed: true`, the same identifiers, and no new Bedrock invocation.
7. Verify the fixed project rows, 1,536 dimensions, project-scoped vector plan, acknowledgment, citations, supersession, and four audit events through approved read-only evidence.

## Titan limits

Titan G1 is fixed to `amazon.titan-embed-text-v1` and output dimension 1,536. The provider and production workflow reject an embedding input above 4,000 JavaScript characters or 8,000 UTF-8 bytes. Memory validation measures the combined type, content, and reasoning exactly as sent. Goal text is checked separately. Overflow returns HTTP 400 before repository access or Bedrock invocation, and content is never truncated.

Every fixed demo input is far below these reviewed limits and Titan G1's documented 8,192-token model limit.

## Cost containment and residual exposure

- Standard mode uses Lambda reserved concurrency 2 and targets rate 2, burst 2, and 300 requests per month.
- Reduced-account fallback uses no positive function reservation while the account quota equals 10 and targets rate 1, burst 1, and 250 requests per month.
- Only 100 accepted slot values exist. Each successful first run uses seven memory embeddings and one goal embedding, for at most 800 successful first-run model calls across all slots.
- Completed replays recover the packet before embedding.
- The scenario has fixed small text, so callers cannot amplify Bedrock tokens.

API Gateway usage-plan throttles and quotas are best effort, not hard cost ceilings. A monthly quota can reset during the judging period. Concurrent first attempts for the same unused slot, transaction failure after embeddings, anonymous `GET /demo` traffic, and retry traffic can add cost. In fallback mode the account-wide ceiling permits as many as 10 concurrent executions, which is weaker than reserved concurrency 2. Fixed slots and idempotent completed replay bound legitimate first-run work, but they do not eliminate extra work from simultaneous initial attempts or failed transactions. The practical exposure has no absolute dollar maximum without a budget or WAF, neither of which is created by this slice. Operators must monitor Bedrock, Lambda, API Gateway, logs, CockroachDB usage, and the 100 slot states, then disable the demo immediately after judging.

Immediate disable command:

```sh
aws lambda put-function-concurrency --region us-west-2 --function-name wever-relay-api --reserved-concurrent-executions 0
```

Expected effect is rejection of new Lambda invocations. This also pauses production `POST /handoffs` because all routes share the function.

Restore reduced-account fallback only after verifying that the account concurrency quota is still exactly 10:

```sh
aws lambda delete-function-concurrency --function-name wever-relay-api --region us-west-2
```

## CockroachDB runtime boundary

The runtime identity and repaired grant set are live. The first authorized slot exposed a contract defect: CockroachDB requires `SELECT` on every `INSERT ... ON CONFLICT` target. The five-table additive repair was applied and verified under a separate approval; its reviewed rollback remains recorded in `RUNTIME_DIAGNOSTICS_AND_GRANT_REPAIR.md`. The repaired migration grants table-wide `SELECT` on all thirteen upsert targets and table-wide `UPDATE` on only `work_sessions` and `continuation_requests`. Application code continues to scope reads by project and changes only `ended_at`, `status`, and `completed_at`.

The file revokes direct `CREATE` from `wever_relay_app`; it does not revoke anything from the built-in `public` role. After grants are applied, inspect effective privileges. Inherited `CREATE` from `public` is a mandatory cutover stop condition. Any change to the built-in role requires separate impact review and approval.

## Secret requirements

An authorized secrets operator must create `/wever-relay/database-url` as an SSM SecureString outside this deployment. The value is the `wever_relay_app` TLS-verifying CockroachDB connection URL. Lambda receives only the parameter name. The URL must never enter a command line, shell history, Git, logs, screenshots, chat, CloudFormation parameter, or Lambda environment variable.

Bedrock uses the execution role and stores no model API key. If the SecureString uses a customer-managed KMS key, add `kms:Decrypt` on only that key after separate review. No such permission is currently proposed.

## Disable after judging

1. Set reserved concurrency to 0.
2. Disable the demo API key:

```sh
aws apigateway update-api-key --region us-west-2 --api-key <API_KEY_ID> --patch-operations op=replace,path=/enabled,value=false
```

3. Capture required redacted evidence.
4. Delete the usage-plan key association, API key, and usage plan.
5. Delete `run`, then `demo`, from the REST API and create a new stage deployment.
6. Remove Lambda permission statements `relay-demo-page` and `relay-demo-run`.
7. If the IAM-protected production route is intentionally retained, restore reserved concurrency 2 in standard mode. In fallback mode, delete the function reservation only after re-verifying that account concurrency remains exactly 10.

## Full rollback order

1. Set reserved concurrency to 0 and disable the API key.
2. Preserve redacted logs and identifiers needed for review.
3. Delete the usage-plan association, key, and plan.
4. Delete the API stage and REST API.
5. Remove Lambda permissions, delete the Lambda function, delete the runtime inline policy, and delete the runtime role.
6. Retain the log group until evidence review completes. Later deletion needs separate approval.
7. Do not automatically delete the SSM parameter, CockroachDB identity, schema, vector index, or application rows.
8. If compromise is suspected, revoke runtime login and rotate the SSM value through the approved secret process.

No deployment may claim success until a real Lambda-to-Bedrock-to-CockroachDB handoff, exact vector-index plan evidence, clean-client browser demo, replay evidence, and visible read-only Managed MCP verification all pass.

## Official references

- [Amazon Titan Embeddings G1 model card](https://docs.aws.amazon.com/bedrock/latest/userguide/model-card-amazon-titan-embeddings-g1---text.html)
- [AWS SAM per-route API authorization](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/sam-property-function-apifunctionauth.html)
- [AWS SAM API usage plan](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/sam-property-api-apiusageplan.html)
- [API Gateway usage plans and best-effort quotas](https://docs.aws.amazon.com/apigateway/latest/developerguide/api-gateway-api-usage-plans.html)
- [Lambda reserved concurrency](https://docs.aws.amazon.com/lambda/latest/dg/configuration-concurrency.html)
- [CockroachDB Node.js driver guidance](https://www.cockroachlabs.com/docs/v26.2/build-a-nodejs-app-with-cockroachdb)
- [CockroachDB transaction retries](https://www.cockroachlabs.com/docs/v26.2/advanced-client-side-transaction-retries)

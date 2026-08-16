# Local implementation status

This repository was initialized locally on August 2, 2026 for the CockroachDB x AWS hackathon. It still has no Git remote. The August 14 production vertical slice and fixed judge-demo hardening and the August 15 reduced-account fallback are implemented and locally verified. The reviewed runtime IAM role and inline policy, 30-day log group, and inactive Lambda exist in account `470115905154` in `us-west-2`. API Gateway, a public endpoint, an API key, a usage plan, Managed MCP, and repository publication remain absent. No Lambda, Bedrock, or CockroachDB invocation has occurred through the AWS deployment.

Any CockroachDB runtime grants, AWS change-set execution, secret creation, Managed MCP configuration, deployment, or publication requires the separate approvals documented in `docs/PRODUCTION_VERTICAL_SLICE_DEPLOYMENT.md`.

Production `POST /handoffs` remains designed for `AWS_IAM`. The judge browser route accepts only a server-mapped slot from 1 through 100 and cannot accept arbitrary workflow fields. Its API key is a proposed metering control, not an AWS credential or strong authorization. Standard mode requires reserved concurrency 2. The reduced-account fallback is valid only at an exact live account quota of 10, has no positive function reservation, and requires rate 1, burst 1, and quota 250 per month. That fallback is weaker because the account can run as many as 10 concurrent executions and API Gateway controls are best effort. Fixed slots and completed replay bound legitimate first runs, while concurrent initial attempts and failed transactions can add limited work. The demo must be disabled immediately after judging. No public URL exists yet.

No pre-existing application code, assets, configuration, or secrets were imported.

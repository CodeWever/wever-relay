# Local implementation status

This repository was initialized locally on August 2, 2026 for the CockroachDB x AWS hackathon. It still has no Git remote. The reviewed AWS runtime, API Gateway, fixed demo routes, API key metering, and usage plan exist in account `470115905154` in `us-west-2`. Public `GET /demo` and authorization boundaries passed. Slot 1 received one failed authorized request. Lambda is disabled with reserved concurrency 0. The confirmed CockroachDB `ON CONFLICT` grant defect and sanitized stage diagnostics are repaired locally but not applied or uploaded. Managed MCP and repository publication remain absent.

Any CockroachDB grant repair, Lambda artifact upload, re-enablement, invocation, secret operation, Managed MCP configuration, deployment change, or publication requires separate approval. The next dependency order is documented in `docs/RUNTIME_DIAGNOSTICS_AND_GRANT_REPAIR.md`.

Production `POST /handoffs` remains protected by `AWS_IAM`. The judge route accepts only a server-mapped slot from 1 through 100 and cannot accept arbitrary workflow fields. Its API key is a metering control, not an AWS credential or strong authorization. The deployed reduced-account controls are rate 1, burst 1, and quota 250 per month. Fixed slots and completed replay bound legitimate first runs, while concurrent initial attempts and failed transactions can add limited work. The Lambda concurrency-zero stop remains active.

No pre-existing application code, assets, configuration, or secrets were imported.

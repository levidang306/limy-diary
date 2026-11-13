# @limy/api

NestJS 12 (ESM) modular monolith. PostgreSQL via Prisma 7 (`prisma/schema.prisma`, client generated to `src/generated/prisma`).

- `src/config/env.ts` — Zod-validated configuration; the API refuses to start on invalid config.
- `src/bootstrap.ts` — shared HTTP setup (prefix `/v1`, Helmet, CORS allow-list, error envelope) used by `main.ts` and e2e tests.
- `src/common/logging.ts` — pino with redaction; request bodies and query strings are never logged.
- `test/*.e2e-spec.ts` — run against the `limy_test` database (`pnpm test:e2e`).

Endpoints so far: `GET /v1/health/live`, `/v1/health/ready`, `/v1/health/version`. Target API: `docs/API.md`.

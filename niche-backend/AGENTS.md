# Backend (folder `niche-backend/`, branch `server`)

## Stack
NestJS 12, TypeScript strict, ESM (relative imports end in `.js`), Node 26 (`.nvmrc`), MongoDB replica set (Mongoose), Redis + BullMQ, Typesense 30.1, Cloudflare R2, Nodemailer, ARQAM OTP. Tests: Vitest. Lint: oxlint (type-aware; always pass a compare function to `.sort`).

## Structure
- `src/shared/` kernel: config (`env.schema.ts`), errors (`domain/error-codes.ts`, `error-http-status.ts`, `i18n/messages/{en,ar}.ts`), envelope, rate limit, logging, health.
- `src/<feature>/` domain -> application -> infrastructure -> presentation (orders, products, search, finance, reviews, ...).
- `src/customer/*`, `src/admin/*` controllers and DTOs per audience.
- `test/*.e2e-spec.ts` end-to-end tests; `src/**/*.spec.ts` unit tests; `src/docs.spec.ts` keeps docs in sync.
- `scripts/` infra, doc generation, OTP test. `docs/openapi`, `docs/postman` are generated.

## Commands
| Command | Purpose |
| --- | --- |
| `npm run infra:start` / `infra:status` / `infra:stop` | Local MongoDB (27018), Redis (6380), Typesense (8108) |
| `npm run start:dev` | API on `PORT` |
| `npm run lint`, `npm run typecheck`, `npm test` | Static checks and unit tests |
| `npm run test:e2e` | E2E (needs infra; one file: `npx vitest run --config ./vitest.config.e2e.ts test/<file>`) |
| `npm run build` | Compile to `dist/` |
| `npm run docs:generate` | Regenerate OpenAPI and Postman (needs infra) |
| `npm run seed:admin`, `npm run seed:dev` | First admin; demo data (empty dev DB only, refuses production) |
| `npm run search:reindex` | Rebuild Typesense from MongoDB |

Setup, env variables and the production checklist: [../README.md](../README.md). Run every command from this folder.

## Conventions
- Adding an error code: `error-codes.ts`, `error-http-status.ts`, both message files, and a row in [../docs/api/errors.md](../docs/api/errors.md). `docs.spec.ts` fails otherwise.
- Adding an env variable: `env.schema.ts`, `.env.example` and `.env`.
- Any endpoint change: DTO/Swagger decorators, `npm run docs:generate`, and the matching file in [../docs/api/index.md](../docs/api/index.md).
- Money is integer fils; never expose supplier, cost or notes to customers (tests scan customer responses).
- Before finishing: lint, typecheck, `npm test`, `npm run test:e2e`, `npm run build`.

## Read for a task
Business rule: [../docs/business.md](../docs/business.md) (one section). Design: [../docs/architecture.md](../docs/architecture.md). Contracts: [../docs/api/index.md](../docs/api/index.md). Status: [STATUS.md](STATUS.md).

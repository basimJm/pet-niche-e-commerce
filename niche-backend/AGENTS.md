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
| `npm run seed:admin`, `npm run seed:dev-data` (alias `seed:dev`) | First admin; dev sample data (idempotent, refuses production) |
| `npm run search:reindex` | Rebuild Typesense from MongoDB |

Setup and env variables: [../README.md](../README.md). Production checklist: [PRODUCTION.md](PRODUCTION.md). CI: `.github/workflows/backend.yml` (`check`: lint, typecheck, unit, build; `e2e`: starts MongoDB rs0 on 27018, Redis on 6380 and Typesense on 8108 with docker `--network host`, then `npm run test:e2e`, required; not verified locally because Actions cannot run here). Frontend integration CI: `.github/workflows/integration.yml` starts the same services, seeds and starts the customer (3110) and admin (3111) dev backends with `scripts/dev-seeded.sh` (fake CI-only `ADMIN_SEED_EMAIL`/`ADMIN_SEED_PASSWORD` as workflow env), then runs `pnpm test:integration` in `niche-customer` and `niche-admin` with `BACKEND_URL`. Run every command from this folder.

## Dev backend with sample data (for the frontends)
`seed:dev-data` drives the real API in-process and fills the database named in `MONGODB_URI`: 5 cities / 10 areas with fees, 3 suppliers, 2 delivery companies, 4 categories, 17 products (16 published, one draft; variants, stock, sale prices, one sold out), 2 banners, the 7 standard pages, 5 customers (`+962799000001`..`05`, OTP `123456`), 15 orders (one per state), reviews, a cart, a wishlist, and the admin from `ADMIN_SEED_EMAIL`/`ADMIN_SEED_PASSWORD` (dev values only, never real secrets). It refuses `NODE_ENV=production` and a non-fixed OTP; re-running on a seeded database changes nothing (a half-filled one from a failed run is refused: drop it). Run from `niche-backend/`, infra started (`npm run infra:start`):
```
export MONGODB_URI='mongodb://127.0.0.1:27018/niche_dev_seeded?replicaSet=rs0' TYPESENSE_COLLECTION_PREFIX=niche_devseed_ PORT=3110 MEDIA_PUBLIC_BASE_URL=http://localhost:3110/media
npm run seed:dev-data          # once; re-run is a no-op. Reset: mongosh --port 27018 niche_dev_seeded --eval 'db.dropDatabase()'
# relaxed limits so integration tests can log in repeatedly (OTP is single use, 60 s resend, 5 per hour per phone by default)
export OTP_RESEND_SECONDS=1 OTP_HOURLY_CAP_PER_PHONE=1000 OTP_HOURLY_CAP_PER_IP=1000 RATE_LIMIT_OTP_LIMIT=1000 RATE_LIMIT_AUTH_LIMIT=1000 RATE_LIMIT_ORDER_LIMIT=1000 RATE_LIMIT_SEARCH_LIMIT=1000 RATE_LIMIT_DEFAULT_LIMIT=10000
npm run build && node dist/main.js    # API at http://localhost:3110/api/v1 (health: /health)
```
`CORS_ORIGINS` (default `http://localhost:3001,http://localhost:3002`) must list the frontend origins. Customers log in with `POST /customer/auth/otp/request` then `/otp/verify` with code `123456` (request again before every login). The admin logs in with `POST /admin/auth/login`.

### Two seeded instances for the frontend integration tests
`scripts/dev-seeded.sh start|stop|status|reseed customer|admin` (npm: `npm run dev:seeded -- customer`, `dev:seeded:stop`, `dev:seeded:status`, `dev:seeded:reseed`, each followed by `-- customer|admin`). It builds, seeds (idempotent), starts the API in the background, waits for `/health` and checks `/customer/products`; PID and log live in `.data/dev-seeded-<port>.{pid,log}`. `reseed` stops it, drops its database, its `storage/media-<port>` and its Typesense collections, then starts again. `stop` only kills the PID it recorded and refuses if another process owns the port.

| Name | Port | Database | Typesense prefix | `MEDIA_PUBLIC_BASE_URL` |
|---|---|---|---|---|
| customer | 3110 | `niche_dev_seeded_customer` | `niche_seedcust_` | `http://localhost:3110/media` |
| admin | 3111 | `niche_dev_seeded_admin` | `niche_seedadmin_` | `http://localhost:3111/media` |

Each instance gets its own Redis database (`REDIS_DB`: customer 1, admin 2, others 3), because the BullMQ queues are unprefixed and instances sharing one database steal each other's search-sync jobs. Other instance: `PORT=3120 DB=niche_x scripts/dev-seeded.sh start x`. The script sets `NODE_ENV=development`, `COOKIE_SECURE=false`, `CORS_ORIGINS` = `http://localhost:` + 3000, 3001, 3002, 3100, 3101, 3102, 3200, 3201 (override with the env var), `OTP_FIXED_CODE_ENABLED=true`, `OTP_FIXED_CODE=123456`, `OTP_RESEND_SECONDS=1`, OTP caps and `RATE_LIMIT_{OTP,AUTH,ORDER,SEARCH}_LIMIT` 100000, `RATE_LIMIT_DEFAULT_LIMIT=1000000`, `ADMIN_LOGIN_MAX_ATTEMPTS=100000`. Dev logins: admin from `ADMIN_SEED_EMAIL` / `ADMIN_SEED_PASSWORD` in the local `.env` (the seed creates the admin from them), customers `+962799000001`..`05` with OTP `123456`. Needs `npm run infra:start` first.

Images: no R2 is needed. The seed uploads generated 800x800 solid-colour PNGs through the normal media pipeline with `STORAGE_DRIVER=local`; files go to `STORAGE_LOCAL_DIR` (`storage/media`) and are served by the API at `MEDIA_PUBLIC_BASE_URL` (`/media/...`) with `Cross-Origin-Resource-Policy: cross-origin` so other origins can show them. Limitations: placeholder colours only (not real product photos), files live on the machine that ran the seed (a reset database leaves orphan files; delete `storage/media`), and `MEDIA_PUBLIC_BASE_URL` must carry the port the API really uses because image URLs in responses are built from it.

## Conventions
- Adding an error code: `error-codes.ts`, `error-http-status.ts`, both message files, and a row in [../docs/api/errors.md](../docs/api/errors.md). `docs.spec.ts` fails otherwise.
- Adding an env variable: `env.schema.ts`, `.env.example` and `.env`.
- Any endpoint change: DTO/Swagger decorators, `npm run docs:generate`, and the matching file in [../docs/api/index.md](../docs/api/index.md).
- Money is integer fils; never expose supplier, cost or notes to customers (tests scan customer responses).
- Before finishing: lint, typecheck, `npm test`, `npm run test:e2e`, `npm run build`.

## Read for a task
Business rule: [../docs/business.md](../docs/business.md) (one section). Design: [../docs/architecture.md](../docs/architecture.md). Contracts: [../docs/api/index.md](../docs/api/index.md). Status: [STATUS.md](STATUS.md).

MongoDB backup and restore (production): `scripts/mongo-backup.sh`, `scripts/mongo-restore.sh`, rehearsal `npm run mongo:restore-rehearsal` (throwaway mongods on 27090/27091 under `.data/restore-rehearsal`, needs local mongod/mongosh/mongodump/mongorestore, about 3 minutes). Details in [PRODUCTION.md](PRODUCTION.md).

Stock reservations: `npm run migrate:reservations` (idempotent; initialises `variants.reserved`, flags legacy order items, recomputes reserved from open orders). E2E helper `test/support/shop.ts` (`bootShop()`) builds a clean shop fixture.

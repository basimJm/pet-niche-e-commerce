# Niche store backend

NestJS API for the niche e-commerce store (see `docs/business.md`, the source of truth for business rules).
Frontend developers: start at `docs/api/index.md`. AI agents: start at `AGENTS.md`.
The backend lives in `niche-backend/`: run every command below from that folder (`cd niche-backend`). Shared docs are in `docs/` at the repository root.

## Frontend workspace (pnpm)

`niche-admin/` (admin, port 3200), `niche-customer/` (store, port 3000) and `packages/` (`core`, `ui`, `api-client`) form a pnpm workspace at the repository root. Requirements: Node 26 and pnpm 11 (`corepack enable`). The backend stays independent (npm).

```bash
pnpm install --fetch-timeout 600000
pnpm -r exec playwright install chromium     # once, for UI tests
pnpm --filter niche-customer dev:mock        # store with mock data, no backend: http://localhost:3000
pnpm --filter niche-admin dev:mock           # admin with mock data: http://localhost:3200
pnpm lint && pnpm typecheck && pnpm test     # 100% coverage thresholds
pnpm build && pnpm test:mock-exclusion       # builds, then proves mocks are absent from dev/prod builds
pnpm -r e2e                                  # Playwright (ar/en, mobile/desktop, light/dark)
pnpm test:secrets                            # secret scan of tracked files
```

Environments: `mock` (no backend), `dev` (real dev backend: copy `.env.dev.example` to `.env.dev`), `prod` (`.env.prod.example`). Deployment (Cloudflare via OpenNext, or a standard Node server): [docs/deployment.md](docs/deployment.md). Caching: [docs/caching.md](docs/caching.md).

## Stack

NestJS 12 (ESM, TypeScript strict), MongoDB (Mongoose), Redis + BullMQ, Typesense, Cloudflare R2, Nodemailer, ARQAM (WhatsApp OTP). No containers: everything runs directly on the machine.

## Requirements

- Node 26 (`nvm use`, see `.nvmrc`)
- MongoDB 7+ (`mongod`, `mongosh`), Redis 7+, Typesense 30+
- Windows: use WSL 2 (Ubuntu) and run everything inside it.

macOS: `brew tap mongodb/brew && brew install mongodb-community redis`.
Typesense (pinned to the tested 30.1): `brew trust --formula typesense/tap/typesense-server@30.1 && brew install typesense/tap/typesense-server@30.1`. The formula is keg-only, so `npm run infra:start` finds the binary in `$(brew --cellar)/typesense-server@30.1/*/bin/` even though it is not on `PATH`. On Ubuntu/WSL install the official `.deb` package instead.
Ubuntu/WSL: install `mongodb-org` from MongoDB's apt repository and `redis-server` from apt.

## Quick start

```bash
npm install
cp .env.example .env        # then adjust values
npm run infra:start         # MongoDB replica set + Redis + Typesense, see below
npm run seed:admin          # first admin from ADMIN_SEED_EMAIL / ADMIN_SEED_PASSWORD
npm run start:dev           # http://localhost:3000/api/v1/health/ready
```

The app validates the environment at startup and refuses to boot on any error (missing variable, wrong type, no replica set, Redis unreachable).

## MongoDB replica set (required for transactions)

Order confirmation runs inside a MongoDB transaction, and transactions only work on a replica set. A single-node replica set is enough locally.

`npm run infra:start` does this for you (data in `.data/`, git-ignored; MongoDB on port 27018 and Redis on 6380 so it never collides with a standalone MongoDB you may already run on 27017). Manually:

```bash
mkdir -p .data/mongo
mongod --dbpath .data/mongo --port 27018 --bind_ip 127.0.0.1 --replSet rs0 &
mongosh --port 27018 --eval 'rs.initiate({_id:"rs0",members:[{_id:0,host:"127.0.0.1:27018"}]})'
```

Connection string: `mongodb://127.0.0.1:27018/niche_dev?replicaSet=rs0`. Check it with `npm run infra:status`; stop with `npm run infra:stop`.
Use different database names per environment (`niche_dev`, `niche_test`, production database).

## Environment

All configuration comes from environment variables, validated by `src/shared/config/env.schema.ts`. `.env.example` lists every variable with a safe dev value; only that file is committed.

## Search (Typesense)

`npm run infra:start` also runs Typesense on port `TYPESENSE_PORT` (default 8108) with data in `.data/typesense` and the key `TYPESENSE_API_KEY` (default `dev-typesense-key`); manually: `typesense-server --data-dir .data/typesense --api-key dev-typesense-key --port 8108`.

- Set `TYPESENSE_COLLECTION_PREFIX` per environment (`niche_dev_`, `niche_test_`, `niche_`) so environments never share a collection. Production needs a strong `TYPESENSE_API_KEY`.
- MongoDB is the source of truth. Every change that affects search writes an event to the `outbox_events` collection in the same transaction as the change (this is why a replica set is required). A dispatcher (`OUTBOX_*` variables) hands events to the BullMQ queue `search`, whose jobs always write the latest database state to Typesense, retrying with exponential backoff (`SEARCH_SYNC_ATTEMPTS`, `SEARCH_SYNC_BACKOFF_MS`). If Redis or Typesense is down, events stay pending and are processed after recovery.
- Failed background events (after all retries) email `ADMIN_ALERT_EMAIL` (throttled by `JOB_ALERT_THROTTLE_MINUTES`). List them with `GET /api/v1/admin/outbox/failed` and re-queue them safely with `POST /api/v1/admin/outbox/retry`.
- Discount start and end dates schedule delayed jobs (`SEARCH_DISCOUNT_JOB_BUFFER_MS`); they are rescheduled when the dates change.
- An hourly reconcile job (`SEARCH_RECONCILE_INTERVAL_MINUTES`) compares MongoDB with Typesense and repairs missing, outdated and extra documents. Run it on demand with `POST /admin/search/reconcile`.
- When a sync fails after all retries it is logged and an email goes to `ADMIN_ALERT_EMAIL` (at most one per `SEARCH_ALERT_THROTTLE_MINUTES`); `MAIL_DRIVER=log` only writes mails to the log in dev, production needs `smtp`. Sync status is part of `/health/ready` (`searchSync`) and `GET /admin/search/status`.
- Admin-editable values (popular-search window, max item quantity, minimum order value) live in the `settings` collection; the matching env variables are defaults.
- Full reindex: `npm run search:reindex` (or `POST /admin/search/reindex`). Run it after first install and after restoring a database. It builds a new collection and swaps an alias, so search keeps working meanwhile.
- If Typesense is down, search returns `503 SEARCH_UNAVAILABLE` and the catalog keeps working; `/health/ready` does not depend on it.

## Authentication setup

- Generate six different secrets (at least 32 characters) for `CUSTOMER_JWT_SECRET`, `CUSTOMER_REFRESH_SECRET`, `ADMIN_JWT_SECRET`, `ADMIN_REFRESH_SECRET`, `REGISTRATION_JWT_SECRET` and `OTP_HASH_SECRET` with `openssl rand -hex 32`. The app refuses to start if two are equal; `change-me` placeholders are rejected in production.
- Dev OTP: `OTP_FIXED_CODE_ENABLED=true` makes every code `123456` and sends nothing. The app refuses to start in production with it enabled. In production set `ARQAM_API_KEY`.
- Refresh tokens live in an httpOnly cookie. In production keep `COOKIE_SECURE` unset (defaults to true) and set `CORS_ORIGINS` to the exact frontend origins. If frontend and API are on different sites, use `COOKIE_SAME_SITE=none` (requires HTTPS).
- Create the first admin: set `ADMIN_SEED_EMAIL` and `ADMIN_SEED_PASSWORD` (12+ characters), then run `npm run seed:admin` (safe to re-run).

## Orders

Confirming an order runs in one MongoDB transaction (stock, order, cart, outbox event, idempotency key), so the replica set is mandatory. The outbox dispatcher then hands `order.confirmed` and `order.status_changed` events to the BullMQ `orders` queue (admin email, customer notification, counters) with retries controlled by `ORDER_JOB_ATTEMPTS` and `ORDER_JOB_BACKOFF_MS`; Redis being down only delays them. Order numbers use `ORDER_NUMBER_PREFIX` and `ORDER_NUMBER_PADDING`; idempotency keys expire after `IDEMPOTENCY_TTL_HOURS`. The state machine is documented in `docs/api/order-state-machine.md`.

## Finance and dashboard

Reports are computed from delivered orders in the report time zone (`REPORT_TIMEZONE`, default `Asia/Amman`); `DASHBOARD_DEFAULT_RANGE_DAYS` and `DASHBOARD_TOP_ITEMS` set the defaults. Formulas and endpoints are in `docs/api/admin/partners-finance.md`.

## Reviews, notifications, banners, pages
Review changes update the product rating and queue a search sync in the same transaction. Admin offers (`POST /admin/notifications/broadcast`) go through the outbox to the `notifications` queue (`NOTIFICATION_JOB_ATTEMPTS`, `NOTIFICATION_JOB_BACKOFF_MS`, `NOTIFICATION_BROADCAST_BATCH_SIZE`); failures email the admin and can be retried with `POST /admin/outbox/retry`. `REVIEW_COMMENT_MAX_LENGTH` limits review text. Banner images use the media flow (`POST /admin/media`).

## Media storage

- `STORAGE_DRIVER=local` (default in dev and tests) writes files under `STORAGE_LOCAL_DIR` and serves them from the path of `MEDIA_PUBLIC_BASE_URL`; the directory is git-ignored.
- `STORAGE_DRIVER=r2` uses Cloudflare R2 (`R2_ENDPOINT`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`) and `MEDIA_PUBLIC_BASE_URL` must be the CDN base URL. Use a different bucket per environment. Production requires `r2` plus `CLOUDFLARE_ZONE_ID` and `CLOUDFLARE_API_TOKEN` (cache purge on replace/delete).
- Upload size limits, image sizes and the orphan cleanup (`MEDIA_ORPHAN_TTL_HOURS`, `MEDIA_CLEANUP_INTERVAL_MINUTES`) are env variables; see `.env.example`.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run start:dev` | Watch mode |
| `npm run lint` | oxlint (type-aware) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Unit tests (no services needed) |
| `npm run test:e2e` | End-to-end tests (needs `npm run infra:start`; uses database `niche_test` and Redis db 15) |
| `npm run search:reindex` | Rebuild the Typesense index from the database (needs infra) |
| `npm run seed:admin` | Create the first admin from env (idempotent) |
| `npm run seed:dev` | Fill an empty dev database with demo data (see below). Refuses to run in production |
| `node scripts/send-test-otp.mjs +962XXXXXXXXX` | Sends one real ARQAM OTP (needs `ARQAM_API_KEY`, `ARQAM_BASE_URL`) |
| `npm run build` | Compile to `dist/` |
| `npm run docs:generate` | Regenerate OpenAPI JSON and Postman collections in `docs/` (needs infra) |

## Architecture

```
src/
  shared/        kernel: config, errors, i18n, HTTP envelope, rate limit, logging, health
  customer/      aggregates customer-facing controller modules  (/api/v1/customer/*)
  admin/         aggregates admin controller modules            (/api/v1/admin/*)
  <feature>/     domain -> application (use cases) -> infrastructure -> presentation
```

Domain code depends on no framework. External services (OTP, storage, search, mail, queue, rate limiting) sit behind interfaces in `application/`, with implementations in `infrastructure/`.

## Conventions

- Relative imports end in `.js` (ESM).
- Every error has a code in `shared/domain/error-codes.ts`, an HTTP status, an Arabic and an English message, and a row in `docs/api/errors.md` (tests enforce this).
- Any endpoint change updates Swagger (decorators), Postman (`npm run docs:generate`) and the matching file in `docs/api/` in the same change.

## Dev seed

For the frontends, run two ready-made seeded instances from `niche-backend/`: `npm run dev:seeded -- customer` (port 3110, db `niche_dev_seeded_customer`) and `npm run dev:seeded -- admin` (port 3111, db `niche_dev_seeded_admin`); stop/status/reseed via `dev:seeded:stop|status|reseed`. Details and the relaxed OTP and rate-limit variables: `niche-backend/AGENTS.md`, section "Dev backend with sample data".

`npm run seed:dev-data` (alias `seed:dev`) fills an **empty** dev database through the real HTTP API (so every record passes production validation): Jordan cities and areas with fees, 3 suppliers, 2 delivery companies with zone costs, 4 categories, 17 products (16 published) with variants and generated images, 5 customers (OTP `123456`), one order in every state (NEW to REFUNDED), reviews, a cart, a wishlist, 2 banners and the 7 standard pages. It also creates the admin from `ADMIN_SEED_EMAIL`/`ADMIN_SEED_PASSWORD`.

- Needs `npm run infra:start` and `OTP_FIXED_CODE_ENABLED=true`.
- It refuses to run when `NODE_ENV=production` (checked before anything else) and when the database already has products or orders. To re-seed, drop the dev database first: `mongosh --port 27018 niche_dev --eval 'db.dropDatabase()'`.
- It obeys rate limits (it waits when it receives 429), so a run takes about a minute.

## Deployment

1. Install Node 26, build with `npm ci && npm run build`, start with `npm run start:prod` (`node dist/main`) under a process manager (systemd or pm2) that restarts it on failure. Run at least one instance; schedulers are safe with several because jobs are idempotent.
2. Put a reverse proxy (nginx, Caddy or a load balancer) with TLS in front. Set `TRUST_PROXY` to the number of proxy hops so rate limits and OTP caps see the real client IP, and so `Secure` cookies work.
3. Run `npm run seed:admin` once, with `ADMIN_SEED_EMAIL` and a strong `ADMIN_SEED_PASSWORD`. Change the password afterwards and remove it from the environment. Never run `seed:dev` in production.
4. Run `npm run search:reindex` once after the first deploy, and check `GET /api/v1/health/ready` (`searchSync`).

### Production checklist

**Environment** (the app exits at startup if any of these is wrong)
- `NODE_ENV=production`, `LOG_PRETTY=false`, `OTP_FIXED_CODE_ENABLED=false` (the app refuses to start otherwise).
- Six distinct random secrets of 32+ characters: `CUSTOMER_JWT_SECRET`, `CUSTOMER_REFRESH_SECRET`, `ADMIN_JWT_SECRET`, `ADMIN_REFRESH_SECRET`, `REGISTRATION_JWT_SECRET`, `OTP_HASH_SECRET`. Placeholder values are rejected.
- `CORS_ORIGINS` set to the exact frontend origins (https), `COOKIE_SECURE=true`, `COOKIE_DOMAIN` if the frontends share a parent domain, `COOKIE_SAME_SITE` matching your domain layout.
- `ARQAM_API_KEY` and `ARQAM_BASE_URL`. Use a live key (a test key delivers every OTP to its own test phone).
- `MAIL_DRIVER=smtp` with `MAIL_FROM`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, plus `ADMIN_ALERT_EMAIL` (failure alerts) and `ADMIN_ORDER_EMAIL` (new orders). Send a test order and confirm both emails arrive; use SPF, DKIM and DMARC on the sender domain.
- Keep secrets in the server's secret store or a root-only env file, never in the repository.

**MongoDB**
- A replica set is mandatory (transactions). Use at least 3 members (or a managed Atlas cluster) with authentication and TLS; a single node is a single point of failure. Use a dedicated production database name, never `niche_dev` or `niche_test`.
- Backups: scheduled `mongodump --oplog` or Atlas snapshots with point-in-time recovery, copies stored off the server, and a restore rehearsed at least once. After any restore run `npm run search:reindex`.

**Redis**
- Redis holds the BullMQ queues, OTP state, rate limits and refresh grace windows. Enable persistence (`appendonly yes`, `appendfsync everysec`), set a password, bind it to a private interface and set `maxmemory-policy noeviction` (BullMQ requires it). If Redis is lost, pending outbox events stay in MongoDB and are re-dispatched.

**Typesense**
- Run Typesense 30.x with a strong `TYPESENSE_API_KEY` and `TYPESENSE_HOST`/`TYPESENSE_PROTOCOL` pointing to a private address (use `https` if it crosses a network). Search is rebuildable from MongoDB: the hourly reconciliation heals drift and `npm run search:reindex` rebuilds it. Back up its data directory only to speed up recovery.

**Cloudflare R2 and CDN**
- Use a separate production bucket and an API token limited to that bucket (object read and write). Set `STORAGE_DRIVER=r2`, `R2_ENDPOINT`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, and `MEDIA_PUBLIC_BASE_URL` to the CDN hostname that fronts the bucket (a custom domain on the bucket).
- Set `CLOUDFLARE_ZONE_ID` and `CLOUDFLARE_API_TOKEN` (token with only Zone, Cache Purge permission for that zone) so deleted media is purged from the cache.
- Keep the bucket private except through the CDN domain; no public listing.

**Cloudflare in front of the API (optional)**
- Proxy the API hostname, use "Full (strict)" TLS, and set `TRUST_PROXY` to cover both Cloudflare and your own proxy hops. Do not cache `/api/v1/*` responses except public catalog routes you choose to cache.

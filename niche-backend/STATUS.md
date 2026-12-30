# Backend status

## Done
All nine delivery phases: foundation, auth and customers, locations/catalog/media, search with outbox sync, cart and wishlist, orders (v2 state machine, outbox, queues), suppliers/delivery companies/finance/dashboard, reviews/notifications/banners/pages, seed and docs/security review. Lint, typecheck, build, unit and e2e tests passed at the end of phase 9. Docs: Swagger (customer and admin), Postman, [../docs/api/index.md](../docs/api/index.md), README with production checklist. Response schemas (G3): every customer and admin operation declares a strict zod schema with `@ApiData` (`src/shared/swagger/api-data.ts`, shared pieces in `common-schemas.ts`); in test runs `ResponseContractInterceptor` fails any response that differs, `npm run test:contract` fails if an operation was never exercised, and `docs.spec.ts` fails if an operation lacks a schema. Best sellers (`GET /customer/products/best-sellers`, setting `catalog.bestSellersWindowDays`) and recommended (`GET /customer/products/recommended`). OpenAPI path parameters: every `{param}` is declared with a schema (param DTOs use `@ApiProperty`; `docs.spec.ts` fails otherwise). Dev sample data: `npm run seed:dev-data` (idempotent, refuses production; 17 products, 5 customers, 15 orders, local generated images; commands in AGENTS.md). Local media is served with `Cross-Origin-Resource-Policy: cross-origin` so the frontends can show it. AI context system (AGENTS.md, docs/architecture.md, docs/api split). Repository restructured: git root is the parent folder; shared docs live in `../docs`.

## Pending
- Git: done. `main`, `server`, `admin`, `customer` are on `origin` (basimJm/pet-niche-e-commerce); the pre-push hook (`core.hooksPath=.githooks`, set per clone) and the `protect-main` ruleset (PR required, no force push, no deletion, no bypass) are active. The repo is still public; the owner will make it private. Work only on branches and open pull requests.
- Not tested against real services: ARQAM (fields confirmed from their docs, no real OTP sent), R2 and Cloudflare cache purge, SMTP.
- Not done: load tests, backup restore rehearsal, multi-instance run, README on Windows/WSL and Ubuntu.
- Example responses in `docs/api` were checked for routes and error codes, not field by field.

## Frontend additions (task 3)
Admin orders (list, detail, actions) carry `customerName` and `customerPhone`; customer `GET /customer/reviews` items and all admin review responses carry `productName` (`{ ar, en }`) and `productSlug`; `GET /customer/sitemap/products` returns `[{ slug, updatedAt }]` of published products (max 5000 per page). The admin customer list already had the `tag` filter (now tested).

## Findings from the end-to-end check against the seeded dev backend
Customer catalog, search, OTP login, cart, address, order with `Idempotency-Key` (replay returns the same order, other body is `IDEMPOTENCY_KEY_REUSED`, missing key is `IDEMPOTENCY_KEY_REQUIRED`), admin login, order list, search and `CONFIRMED` transition all matched docs/api. No missing endpoint for either app. Notes for the frontends: the OTP is single use (request again before every login; 60 s resend and 5 per hour per phone by default, see AGENTS.md for relaxed dev limits); the admin order list filters by internal status (`NEW`, not `RECEIVED`); order detail has no `allowedActions`, the admin derives actions from `docs/api/order-state-machine.md`; `GET /customer/products/:id/reviews/me` is `404` when there is no review (documented).

## Seeded dev instances (task 4)
`scripts/dev-seeded.sh` (`npm run dev:seeded`) starts, seeds, health-checks, stops and reseeds the customer (3110) and admin (3111) dev backends; see AGENTS.md. Both were started and answer `/health` and `/customer/products`.

## Hardening (task 5)
Reviewed customer/admin auth, cookies, CORS, rate limits, validation, mass assignment and error bodies: already sound (whitelist plus forbidNonWhitelisted on every DTO, httpOnly path-scoped refresh cookie, origin check on refresh/logout, no stack in errors, production env guards). Added: a docs test that walks every customer OpenAPI response schema and fails on supplier, cost, margin, notes, tags and similar field names; admin page content now rejects raw HTML tags and `javascript:`/`vbscript:`/`data:` links (`isSafeMarkdown`, VALIDATION_FAILED); `seed:admin` refuses a `change-me` password in production; `.github/workflows/backend.yml` (lint, typecheck, unit, build; e2e is skipped in CI because it needs a MongoDB replica set, Redis and Typesense with fixed ports and settings, run it locally); [PRODUCTION.md](PRODUCTION.md). Open decisions: `SWAGGER_ENABLED` and `RATE_LIMIT_FAIL_OPEN` default to true and `TRUST_PROXY` to false; set them explicitly in production (see PRODUCTION.md).

## Hardening 2 (task 6)
`SWAGGER_ENABLED` unset: on outside production, off in production. OTP, login, refresh, register and order-creation rate limits fail closed (`503 SERVICE_UNAVAILABLE`) when Redis is down; other routes keep `RATE_LIMIT_FAIL_OPEN`. Client IP: `TRUSTED_PROXY_MODE=none|cloudflare` and `TRUSTED_PROXY_CIDRS` (default ignores spoofable headers; e2e proves it); setup in PRODUCTION.md. Frontend revalidation through the outbox (`REVALIDATE_URL`, `REVALIDATE_SECRET`, `REVALIDATE_TIMEOUT_MS`, `REVALIDATE_MAX_ATTEMPTS`; fake-receiver e2e). `GET /admin/pages/:slug` unknown slug is `404 RESOURCE_NOT_FOUND`; admin and customer login errors follow `Accept-Language` (tested); new `GET /admin/customers/tags` returns `string[]` (sorted, max 200). CI: backend.yml now has an e2e job with MongoDB rs0, Redis and Typesense containers; it could not be run locally (GitHub Actions), watch the first PR run.

## Orders: delivery area (task 9)
Admin order list, detail and every action response also carry `deliveryAreaName` and `deliveryCityName` (`{ ar, en } | null`, from the order's address snapshot).

## Stock and reliability hardening (task 10)
Audit (before the work) and result per item. "Done" is updated as each slice lands.

| # | Item | Exists? | Gap | Slice |
|---|---|---|---|---|
| 1 | MongoDB production | Only two README lines ("at least 3 members", `mongodump --oplog`) | No scripts, no auth/keyfile/bind/systemd doc, no tested restore, wrong three-member wording | Done: `scripts/mongo-backup.sh`, `mongo-restore.sh`, `mongo-restore-rehearsal.sh` (run locally, passes), PRODUCTION.md |
| 2 | Reservation per variant | No: only `variant.quantity`, decremented at checkout, restored on cancel via `item.stockHeld` | No `reserved`, no ledger, no migration | Done (slice 2) |
| 3 | Race tests | Partial (last item, cancel vs reject) | 50 concurrent confirmations, reserved invariants | Done: `test/stock-races.e2e-spec.ts` (two users/last item, 50 concurrent confirmations on 20 units through the use case because the HTTP order limit is per IP, cancel vs admin confirm with ledger check) |
| 4 | Transactions | Checkout, stock, cart, outbox and idempotency record share one `MongoUnitOfWork` transaction (driver retries transient errors) | No injected-failure test | Done: injected `TransientTransactionError` retried (one order, one ledger row, one event); permanent failure rolls back order, stock, ledger, outbox, key and cart |
| 5 | Outbox | Unique `_id`, same-transaction append, dispatcher, `requeueStuck` sweeper, exponential retries, idempotent consumers, `GET /admin/outbox/failed`, `POST /admin/outbox/retry`, admin email on permanent failure | No e2e for Redis-down/crash recovery; jobId carries an attempt suffix | Done: e2e for publisher failure then recovery, stale `dispatching` requeue, failed list and retry (repeat-safe). jobId suffix kept (see Decisions). The revalidation publisher has no failure email (not required, not added) |
| 6 | Idempotency | Key required, unique `{customerId,key}`, request hash, `IDEMPOTENCY_KEY_REUSED`, sequential replay test | No concurrent same-key test; a duplicate losing the last item may get 409 instead of the first order | Fixed: a failed confirm now returns the order of an existing key record; e2e with 8 and 6 concurrent same-key requests (also on the last unit), changed body, missing key, per-customer keys |

### Decisions (for the owner)
- MongoDB restore needs an auth-less restore node because `--oplogReplay` cannot be combined with namespace filters and the archive carries the users; documented in PRODUCTION.md.
- Reservations: "confirm order" means the customer checkout (reserve), not the admin CONFIRMED status. `variant.quantity` stays the published available count; `available` and `reserved` are additive. DELIVERED consumes the reservation but keeps `stockHeld` so a later return can restock. RETURNED from DELIVERY_FAILED without restock writes the reservation off (safest). Legacy items without `stockReserved` behave as before until `npm run migrate:reservations` (idempotent) is run. Admin edits `available` as an absolute set (ledger row `admin_adjust`); removing a variant with reserved units is 409 `RESOURCE_IN_USE`. The ledger (`stock_movements`) has no admin endpoint yet.
- Outbox BullMQ jobId keeps an attempt suffix (`order-event-<id>-<attempts>`) so retries are not deduplicated by BullMQ; event id stays unique in Mongo.
- Not tested here: a real off-server copy (rclone/R2), systemd, docker (not installed), a production-sized dump, GitHub Actions.

## Next
Owner asks: commit, push `server`, open a PR. Then start the customer and admin apps from [../docs/api/index.md](../docs/api/index.md).

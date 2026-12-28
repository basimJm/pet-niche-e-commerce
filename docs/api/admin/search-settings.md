# Admin: search index, settings, failed events



## 10.7 Search index

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/admin/search/status` | `data`: `{ "engine": "up" \| "down", "collection", "indexedDocuments", "publishedProducts", "inSync", "sync": { same fields as `searchSync` in the health check } }`. Never fails when the engine is down (`engine: "down"`). |
| POST | `/admin/search/reindex` | `202` `{ "jobId", "status": "queued" }`. Rebuilds the whole index in a new collection and swaps it in without downtime; changes made while it runs are replayed, so none is lost. The same can be run from a terminal with `npm run search:reindex`. |
| POST | `/admin/search/reconcile` | Compares the index with the catalog now and repairs every difference. `data`: `{ "at", "missing", "outdated", "extra", "fixed" }`. |

How the index stays in sync: every change that affects search (create, update, delete, price, discount, stock, status, category, rating) writes an event to a MongoDB outbox in the same transaction as the change. A dispatcher turns events into queue jobs that write the latest database state to Typesense, with retries and backoff. If Typesense or Redis is down, events stay pending and are processed after recovery. Discount start and end times schedule their own jobs, and a reconcile job runs every `SEARCH_RECONCILE_INTERVAL_MINUTES` (default 60) to fix missing, outdated and extra documents. When a sync fails after all retries the admin is emailed (`ADMIN_ALERT_EMAIL`) and the event is retried after a cooldown.

Errors: `401 UNAUTHENTICATED`.

## 10.8 Settings

Values the admin can change at runtime; the environment variable only provides the default.

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/admin/settings` | `data`: `[{ "key", "value", "default", "min", "max", "description", "updatedAt" }]` for `search.popularWindowDays` (1-365), `catalog.bestSellersWindowDays` (1-365, best-sellers window), `cart.maxItemQuantity` (1-1000) and `order.minOrderValue` (fils, 0-1000000000). |
| PATCH | `/admin/settings/:key` | Body `{ "value": 30 }`. Returns the updated setting. |

Errors: `401 UNAUTHENTICATED`, `404 RESOURCE_NOT_FOUND` (unknown key), `422 VALIDATION_FAILED` (not an integer or out of range).

## 10.10 Failed background events

Order and search events are processed in the background with retries. An event that fails after every retry is marked `failed`, logged, and the admin is emailed (`ADMIN_ALERT_EMAIL`, at most once per source per `JOB_ALERT_THROTTLE_MINUTES`). Failed events are also retried automatically after `OUTBOX_FAILED_RETRY_SECONDS`.

| Method | Path | Request | Notes |
| --- | --- | --- | --- |
| GET | `/admin/outbox/failed` | `page`, `limit` | Paginated failed events: `id, type, aggregateId, attempts, lastError, failedAt, createdAt`. |
| POST | `/admin/outbox/retry` | `{ "ids": ["..."]? }` | `201` `{ "retried": 3 }`. Puts the given failed events (all when `ids` is omitted) back to pending. Safe to repeat: only `failed` events move and every job is idempotent. |

Errors: `401 UNAUTHENTICATED`, `422 VALIDATION_FAILED`.

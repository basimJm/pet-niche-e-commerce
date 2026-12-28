# Common rules

Shared by every endpoint: base URLs, headers, response shape, pagination, rate limits, money, dates, language and the shared health endpoints. Errors are in [errors.md](errors.md).

Everything a frontend needs to call this API without reading backend code.
Updated in the same step as any endpoint change. Published contracts are never broken: fields and error codes are only added, not renamed or removed.

# 1. Base URLs and documents

| What | Value |
| --- | --- |
| API base (dev) | `http://localhost:3000/api/v1` (port from `PORT`) |
| Customer routes | `/api/v1/customer/*` |
| Admin routes | `/api/v1/admin/*` |
| Shared routes | `/api/v1/health`, `/api/v1/health/ready` |
| Swagger (customer) | `/docs/customer` (JSON: `/docs/customer.json`) |
| Swagger (admin) | `/docs/admin` (JSON: `/docs/admin.json`) |
| Postman | `niche-backend/docs/postman/*.postman_collection.json` + `dev.postman_environment.json` |

Swagger is served when `SWAGGER_ENABLED=true`; unset, it is on outside production and off in production.

# 2. Headers

| Header | Direction | Notes |
| --- | --- | --- |
| `Accept-Language` | request | `ar` or `en` (regional tags such as `ar-JO` work). Default comes from `DEFAULT_LANGUAGE`. Controls every message. Catalog content is returned as `{ "ar": "...", "en": "..." }` regardless. |
| `Content-Language` | response | The language that was used for messages. |
| `X-Request-Id` | both | Optional on request (8-64 chars of `A-Za-z0-9_-`); otherwise generated. Always returned and repeated as `requestId` in error bodies. Quote it when reporting a problem. |
| `Authorization: Bearer <accessToken>` | request | Protected routes (added with auth). |
| `Idempotency-Key` | request | Required on order confirmation (added with orders). |
| `RateLimit-Limit`, `RateLimit-Remaining`, `RateLimit-Reset` | response | Current window of the limiter that applied. |
| `Retry-After` | response | Seconds to wait; sent with `429`. |

Browsers must send requests with `credentials: 'include'` once cookies are used (see auth). Allowed origins come from `CORS_ORIGINS`.

# 3. Response shapes

Success (HTTP 2xx):

```json
{ "success": true, "data": {}, "meta": {}, "message": "" }
```

- `data` is the payload (`null` when there is nothing to return).
- `meta` is `{}` unless the endpoint paginates (see "5. Lists" below).
- `message` is usually empty; when present it is already translated.
- Response schemas: every success response of every operation has a typed schema in the OpenAPI documents (`components.schemas`, envelope included). Objects are strict: a field not in the schema never appears. Generate frontend types from `niche-backend/docs/openapi/*.json`; do not hand-write response types. The backend test suite checks every real response against its schema (`npm run test:contract`).
- Errors: every operation lists the shared `ErrorResponse` schema as its `default` response (`success: false`, `error.code`, `error.message`, `error.details[]`, `requestId`). The test suite checks every real error body against it.

Error (HTTP 4xx/5xx):

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "Some of the submitted data is not valid.",
    "details": [
      { "field": "qty", "rule": "min", "message": "qty is too small." }
    ]
  },
  "requestId": "8778b580-2126-49e6-b4cb-6dc19bab6afa"
}
```

- Branch on `error.code`, never on `message` (messages are translated and may change).
- `details` is an array, empty unless the error is about specific fields. `field` is a dotted path (`address.city`).
- No stack traces or internal text are ever returned.

# 5. Lists: pagination, sorting, filtering

Every list endpoint accepts:

| Query | Type | Notes |
| --- | --- | --- |
| `page` | integer >= 1 | Default 1. |
| `limit` | integer >= 1 | Default `PAGINATION_DEFAULT_LIMIT` (20); above `PAGINATION_MAX_LIMIT` (100) returns `VALIDATION_FAILED` with `field: "limit"`. |
| `sort` | string | Comma list of the endpoint's sortable names; prefix `-` for descending, e.g. `sort=-price,name`. Unknown names return `VALIDATION_FAILED` with `field: "sort"`. |

Endpoint-specific filters are documented per endpoint. Paginated responses put the array in `data` and this in `meta`:

```json
{ "page": 2, "limit": 20, "total": 41, "totalPages": 3 }
```

# 6. Rate limiting

Fixed window per client IP. Stricter profiles apply to auth, OTP, search and order creation; all limits come from environment variables. Exceeding a limit returns `429 RATE_LIMITED` with `Retry-After`. The client IP is the connection address; `X-Forwarded-For` and `CF-Connecting-IP` are used only when the operator configured trusted proxies (`TRUST_PROXY`, `TRUSTED_PROXY_MODE`), see `niche-backend/PRODUCTION.md`.

If the limiter's Redis is unreachable, OTP, login (admin and customer), refresh and order-creation routes **fail closed** with `503 SERVICE_UNAVAILABLE` (no request is served unchecked); every other route stays available (`RATE_LIMIT_FAIL_OPEN`, default true). Clients should show a retry message for that `503`.

# 7. Money, dates, language

- Money is always an integer number of **fils** (1 JOD = 1000 fils). Never send or expect decimals.
- Dates are ISO 8601 in UTC (`2026-12-27T15:00:00.000Z`). Convert to `Asia/Amman` for display.
- Catalog text is `{ "ar": "", "en": "" }`.

# 8. Shared endpoints

## `GET /api/v1/health`
Auth: none. Liveness.

```json
{ "success": true, "data": { "status": "ok", "uptimeSeconds": 42 }, "meta": {}, "message": "" }
```

## `GET /api/v1/health/ready`
Auth: none. Readiness: MongoDB (must be a replica set) and Redis.

```json
{
  "success": true,
  "data": {
    "status": "ok",
    "info": { "mongodb": { "status": "up", "replicaSet": "rs0" }, "redis": { "status": "up" } },
    "error": {},
    "details": { "mongodb": { "status": "up", "replicaSet": "rs0" }, "redis": { "status": "up" } }
  },
  "meta": {},
  "message": ""
}
```

`data.searchSync` is added to the response and never makes the check fail: `{ "status": "ok" | "degraded", "engine": "up" | "down", "pendingEvents", "inFlightEvents", "failedEvents", "oldestUnprocessedSeconds", "lagWarnSeconds", "lastReconcile": { "at", "missing", "outdated", "extra", "fixed" } | null }`. `degraded` means the search index may lag the catalog (engine down, failed sync events, or the oldest unprocessed change older than `lagWarnSeconds`).

Errors: `503 SERVICE_UNAVAILABLE` when a dependency is down.

# Admin: authentication and customers



## 10.1 Authentication

Admins sign in with email and password. The scheme matches the customer one: a short-lived access token (`Authorization: Bearer`) plus a rotating refresh token in the httpOnly cookie `admin_rt` (path `/api/v1/admin/auth`). Use `credentials: 'include'`, restore the session with `POST /admin/auth/refresh`, and follow the rotation rules in [customer/auth.md](../customer/auth.md) (9.1). Customer tokens do not work on admin routes and vice versa.

### `POST /admin/auth/login`

Request `{ "email": "owner@example.test", "password": "..." }` -> `200`

```json
{ "success": true, "data": {
  "admin": { "id": "665f...", "email": "owner@example.test", "name": "Owner", "role": "owner" },
  "accessToken": "eyJ...", "tokenType": "Bearer", "expiresIn": 900
}, "meta": {}, "message": "" }
```

Errors: `401 INVALID_CREDENTIALS` (same answer for an unknown email and a wrong password), `429 TOO_MANY_LOGIN_ATTEMPTS` (locked, see `Retry-After`), `422 VALIDATION_FAILED`.

### `POST /admin/auth/refresh`, `POST /admin/auth/logout`

Same behaviour as the customer endpoints (cookie only, no body). Errors: `401 INVALID_REFRESH_TOKEN`, `403 FORBIDDEN` (bad `Origin`).

### `GET /admin/auth/me` (Bearer)

-> `200` `{ "data": { "id": "665f...", "email": "owner@example.test", "name": "Owner", "role": "owner" } }`. Errors: `401 UNAUTHENTICATED`.

The first admin is created with `npm run seed:admin` (from `ADMIN_SEED_EMAIL` / `ADMIN_SEED_PASSWORD`).

## 10.2 Customers

All endpoints need an admin Bearer token (`401 UNAUTHENTICATED` otherwise). Unlike the customer API, admin responses include the internal fields. Customer object:

```json
{ "id": "665f...", "phone": "+962791234567", "firstName": "Omar", "lastName": "Haddad",
  "status": "active", "blockedAt": null, "blockReason": null, "notes": "", "tags": ["vip"],
  "lastLoginAt": "2026-01-02T08:00:00.000Z", "createdAt": "2026-01-01T10:00:00.000Z" }
```

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/admin/customers` | Paginated. Filters: `status` (`active` or `blocked`), `tag`, `search` (name or phone). Sort: `createdAt`, `firstName`, `lastName`, `lastLoginAt` (default `-createdAt`). |
| GET | `/admin/customers/tags` | Distinct tags in use, sorted A to Z, at most 200: `data` is `string[]`. For the `tag` filter. |
| GET | `/admin/customers/:id` | Customer plus `addresses` (customer address objects). |
| POST | `/admin/customers/:id/block` | Body `{ "reason": "..." }` optional -> `201`. Ends all their sessions immediately and prevents sign-in. |
| POST | `/admin/customers/:id/unblock` | -> `201`. |
| PATCH | `/admin/customers/:id/notes` | Body `{ "notes": "..." }` (max 2000). |
| PATCH | `/admin/customers/:id/tags` | Body `{ "tags": ["vip"] }` replaces the list (max 20 tags). |

List example: `GET /admin/customers?search=omar&status=active&sort=-createdAt&page=1&limit=20` -> `200`; `data` is an array of customer objects and `meta` is `{ "page": 1, "limit": 20, "total": 1, "totalPages": 1 }`.

Errors: `404 RESOURCE_NOT_FOUND`, `422 VALIDATION_FAILED` (including an unsupported `sort`).

> Order history and total spend appear on the customer detail once orders exist.

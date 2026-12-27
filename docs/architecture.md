# Architecture

How the three applications relate and the technical rules they share. Business rules are in [business.md](business.md); endpoint contracts in [api/index.md](api/index.md).

## 1. Applications
| App | Where | Role |
| --- | --- | --- |
| Backend API | this repository (`src/`), branch `server` | The only holder of data and business rules. NestJS, MongoDB, Redis/BullMQ, Typesense, R2. |
| Customer site | not created yet, branch `customer` | Next.js. Calls only `/api/v1/customer/*` (and the shared health routes). |
| Admin panel | not created yet, branch `admin` | Next.js. Calls only `/api/v1/admin/*`. |

The frontends never read the database or Typesense directly. They are built from [api/index.md](api/index.md) alone, without reading backend code.

## 2. Backend layers
`src/shared` is the kernel (config, errors, i18n, response envelope, rate limit, logging, health). Each feature folder is `domain` (no framework) -> `application` (use cases, interfaces for OTP, storage, search, mail, queue) -> `infrastructure` -> `presentation`. `src/customer/*` and `src/admin/*` hold only the controllers and DTOs of each audience; they call the feature use cases and never expose domain objects directly (views strip private fields).

## 3. Authentication
- Customer: phone + OTP (6 digits, 5 minutes, attempt limits, resend after 60 s). A new phone gets a short registration token, then `register/complete` creates the customer. Details: [api/customer/auth.md](api/customer/auth.md).
- Admin: email + password (argon2) with login throttling. Details: [api/admin/auth-customers.md](api/admin/auth-customers.md).
- Both: a short-lived access token in `Authorization: Bearer`, and a refresh token only in an httpOnly cookie (`customer_rt` / `admin_rt`), rotated on every use, stored hashed, revocable, with reuse detection and a short grace window for concurrent refreshes. Separate secrets per audience; a customer token never works on admin routes.
- Blocking a customer revokes all their sessions at once.

## 4. Order flow
1. Customer confirms checkout with an `Idempotency-Key`. One MongoDB transaction: re-validate price, stock and delivery fee, conditionally decrement stock, create the order (with item, address and fee snapshots), clear the cart (not for buy now), write an outbox event.
2. After commit, the outbox dispatcher moves events to the BullMQ `orders` queue (admin email, customer notification, counters, search sync). Redis being down only delays them.
3. The admin moves the order through the state machine ([api/order-state-machine.md](api/order-state-machine.md)); every change is a conditional update on the current status and is written to the timeline with actor and time.
4. Money is integer fils; supplier cost and supplier data are snapshotted per item and are private. Formulas: [business.md](business.md) section 6.

## 5. Data ownership
- MongoDB is the source of truth for everything, including price and stock. Checkout and product pages read MongoDB, never Typesense.
- Typesense holds a derived, rebuildable copy of active and out-of-stock products (no private fields).
- Redis holds queues, OTP state, rate limits and short grace windows only; losing it loses no business data.
- R2 holds media; the database keeps the stable media id and the object key.
- Customers reach only their own resources. Admin routes are admin-only.

## 6. Search sync
Every change that affects search writes an outbox event in the same transaction as the change. A BullMQ job then indexes the latest database state (so out-of-order jobs cannot write old data), with retries and backoff. Delayed jobs re-sync prices when a discount starts or ends. An hourly reconcile job repairs missing, outdated and extra documents, and a full reindex builds a new collection behind an alias and replays changes made during the build. Failed events email the admin and can be retried through the admin outbox endpoints. Health exposes the sync status. Operations: [README.md](../README.md).

## 7. Shared rules
- One response envelope for success and error, stable error codes, never a stack trace: [api/common.md](api/common.md), [api/errors.md](api/errors.md).
- Arabic and English by `Accept-Language`; catalog content stored as `{ ar, en }`; both languages must have the same message keys.
- DTO validation with whitelisting on every input; pagination, sorting and filtering on every list.
- Rate limits are stricter on auth, OTP, search and order creation.
- No hardcoded values: URLs, keys, limits, durations and fees come from env or the database settings; env is validated at startup.
- Dates are stored in UTC; reports use `Asia/Amman`.
- Any contract change updates Swagger, Postman and the matching [api/](api/index.md) file in the same task; published contracts are never broken.

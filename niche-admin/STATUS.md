# Admin panel status

## Done
A-01 skeleton on branch `foundation` (not merged): shell with sidebar for all 16 sections, login layout, dashboard empty state, `noindex`, ar/en, themes, env files, OpenNext config, unit and Playwright tests (ar/en, mobile/desktop, light/dark, axe). Screens are placeholders until their tasks. The backend contract it needs is complete: see [../niche-backend/STATUS.md](../niche-backend/STATUS.md). Response schemas (G3) are done, so the typed client covers responses.

## Screens and endpoints (contracts: [../docs/api/index.md](../docs/api/index.md))
The admin is `noindex`. Every screen needs the admin session except login.

| # | Screen | Endpoints |
| --- | --- | --- |
| A1 | Login, session restore, logout | `POST /admin/auth/login`, `/refresh`, `/logout`, `GET /admin/auth/me` |
| A2 | Dashboard: cards and 6 charts, date range | `GET /admin/dashboard/cards`, `/charts` |
| A3 | Orders list: filters, search, sort | `GET /admin/orders` |
| A4 | Order detail: timeline, items, finance, notes, all actions (confirm, reject, assign supplier, supplier steps, switch supplier, delivery, shipment, deliver, cancel, return, refund, correct status) | `GET /admin/orders/:id`, `POST /:id/transition`, `PATCH /:id/suppliers/:supplierId`, `POST /:id/switch-supplier`, `/refunds`, `/correct-status`, `PATCH /:id/shipment`, `/notes` |
| A5 | Products list and product form: variants, media, pricing, discount, stock, SEO, status, supplier | `GET/POST /admin/products`, `GET/PATCH /:id`, `PATCH /:id/status`, variants routes, `DELETE /:id` |
| A6 | Categories | `GET/POST /admin/categories`, `GET/PATCH/DELETE /:id` |
| A7 | Media library and upload | `POST/GET /admin/media`, `GET/DELETE /:id`, `PUT /:id/file` |
| A8 | Customers list and profile: block, notes, tags, orders | `GET /admin/customers`, `/:id`, `POST /:id/block`, `/unblock`, `PATCH /:id/notes`, `/tags`, `GET /admin/orders?customerId=` |
| A9 | Suppliers list and detail: products, payments, balance | `GET/POST /admin/suppliers`, `GET/PATCH/DELETE /:id`, `/:id/products`, `/:id/payments` |
| A10 | Delivery companies: zone costs, balance, settlements | `GET/POST /admin/delivery-companies`, `GET/PATCH/DELETE /:id`, `PUT/DELETE /:id/zone-costs/:areaId`, `GET /:id/settlements` |
| A11 | Finance: report, supplier payments, delivery settlements, net settlement | `GET /admin/finance/report`, `/supplier-payments`, `/delivery-settlements`, `POST` and `DELETE` of the same, `POST /delivery-companies/:id/net-settlement` |
| A12 | Locations: cities, areas, fees | `/admin/locations/cities[/:id]`, `/admin/locations/areas[/:id]` |
| A13 | Reviews moderation | `GET /admin/reviews`, `/:id`, `POST /:id/hide`, `/unhide` |
| A14 | Notifications: broadcast and history | `POST /admin/notifications/broadcast`, `GET /broadcasts[/:id]` |
| A15 | Banners | `/admin/banners[/:id]` plus media upload |
| A16 | Static pages editor (Markdown, both languages, preview) | `GET /admin/pages`, `GET/PUT /admin/pages/:slug` |
| A17 | Settings | `GET /admin/settings`, `PATCH /admin/settings/:key` |
| A18 | System: search index status, reindex, reconcile, failed events and retry | `GET /admin/search/status`, `POST /reindex`, `/reconcile`, `GET /admin/outbox/failed`, `POST /outbox/retry` |

## Missing endpoints
None found for the admin.

## Pending tasks
Shared package tasks are in [../packages/STATUS.md](../packages/STATUS.md).
- [x] A-01 App skeleton, i18n (ar, en), brand config, themes, `noindex`, shell: sidebar, topbar, command search (after foundation)
- [x] A-02 A1 Auth and route guard (API: login, refresh, logout, me)
- [x] A-03 A2 Dashboard (API: cards, charts)
- [x] A-04 A3 and A4 Orders list and detail with the state-machine actions allowed per status ([../docs/api/order-state-machine.md](../docs/api/order-state-machine.md))
- [x] A-05 A5, A6, A7 Catalog: products (full-page form, variants, gallery, status, delete drafts), categories, media upload and replace
- [x] A-06 A8 Customers
- [x] A-07 A9, A10 Suppliers and delivery companies
- [x] A-08 A11 Finance
- [x] A-09 A12 Locations (cities and areas on one page)
- [x] A-10 A13, A14, A15, A16 Content: reviews, broadcasts, banners, pages
- [x] A-11 A17, A18 Settings and system tools
- [x] A-12 Reusable data table, filters, forms, confirm dialogs, toasts, empty, error, skeleton states
- [x] A-13 Mock data and handlers for every endpoint above, all states (mock environment only)
- [x] A-14 Unit and component tests (100% coverage threshold)
- [x] A-15 Playwright: every screen and critical flow, ar and en, mobile and desktop, both themes, snapshots
- [x] A-16 Integration tests against the real dev backend
- [x] A-17 Web Vitals and Lighthouse budgets enforced in tests; new-deployment detection

## Next
All tasks A-01..A-17 are done. Phase 3 follow-ups: see Shared requests.

## Decisions
- Orders show the customer name and phone (fallback: the id); reviews show the product name in the active language (fallback: slug, then id); finance `meta.pending` is typed through `ListResult<T, M>`.
- Version check: polls `/api/version` every `ui.versionPollMs` and when the tab becomes visible; reloads only after a navigation and when no input is unsaved, otherwise shows a banner.
- Budgets (`perf/budgets.ts`): score performance 0.9, accessibility 0.95, best practices 0.9; LCP 2.5 s, TBT 300 ms, CLS 0.1, FCP 1.8 s, 400 KB of script per page. Raise only with a reason.
Format: question, choice, why, how to change.
- Where do supplier payments and delivery settlements live? In Finance; detail pages link there. Avoids duplicate flows; move the DataLists if needed.
- Money input? Decimal JOD parsed to integer fils; never floats stored. Change in the money field kind in kit/Form.
- Optional empty fields? Omitted on create, null on update (localized too). Change in `toBody`.
- Mock scenario selection? Cookie `niche-mock-scenario`; mock environment only.
- Product form: discount is flattened, variant imageIds not editable, variant color needs a name, gallery/video managed as media ids via pick lists. Safest subset of the API; extend in ProductFormScreen.
- Product status change/delete? Any status via confirm (server decides); only drafts can be deleted.
- Order transitions? Follow `FLOW` in `order-flow.ts` (REFUNDED to RETURNED is an assumption); correct-status is always offered and the server decides. RETURNED has a restock checkbox defaulting to true. Cancel/reject send only a reason. Customer is shown as an id link.
- Customers: block reason optional (max 500), notes max 2000, tags comma-separated, block/unblock through confirm.
- Review hide: optional internal reason (max 500) with confirm.
- Broadcasts: only title and body (no `data` map).
- Page editor: empty languages sent as empty strings; the server validates publishing.
- Settings: numeric only with min/max from the API.
- Outbox retry sends `{ids}` or `{}` for all.
- Zone-cost areas already taken are hidden in the add select; net settlement company chosen with a select.
- Badge tone: coloured text with a dot and border (the new hearth colours pass AA, checked by axe).
- Snapshots are macOS-only; CI runs with `--ignore-snapshots`.

## Test commands for phases 3 and 4
- `BACKEND_URL=http://localhost:3111 ADMIN_SEED_EMAIL=... ADMIN_SEED_PASSWORD=... pnpm test:integration`: 23 API tests plus 23 mock-parity tests against the seeded dev backend (skipped without `BACKEND_URL`). Mutations clean up after themselves; the order test confirms a NEW order and corrects it back, so reseed (`npm run dev:seeded:reseed -- admin`) when the seed is needed pristine.
- `pnpm e2e:dev`: Playwright smoke of `next dev` against the real backend on port 3201 (copy `.env.dev.example` to `.env.dev`, set `NEXT_PUBLIC_API_BASE_URL`; the backend `CORS_ORIGINS` must list `http://localhost:3201`).
- `pnpm test:perf`: Lighthouse budgets (`perf/budgets.ts`) on the production mock build (`pnpm build:mock` first), own port 3203.
- Security checks (headers, noindex, no-store, storage) are in `e2e/security.spec.ts`; new-deployment detection (`/api/version`, `VersionWatcher`) in `src/presentation/VersionWatcher.tsx`.

## Task 3 results (backend alignment)
- Page editor: unknown slug answers 404, the screen offers an empty new page. Customers tag filter is a select fed by `GET /admin/customers/tags` (the free-text filter option was removed from the table kit). Login sends the active locale as `Accept-Language`.
- Totals: 172 unit tests at 100% coverage, 262 e2e, 5 mock-exclusion (6 node tests), 5 perf pages, 46 integration, 15 dev smoke; `build:node` and `cf:build` succeed (both need a temporary `.env.prod` copied from `.env.prod.example`).

## Task 4 results (order area names)
- Orders list has an Area column and the detail facts an Area row (`deliveryAreaName`, `deliveryCityName`, localized, dash fallback `admin.common.dash`). Mocks carry the fields. 173 unit tests at 100%, 262 e2e (order snapshots regenerated), 46 integration pass.

## Shared requests
- `@testing-library/user-event` as a shared dev dependency.
- `pnpm-lock.yaml` (root) changed because `lighthouse` and `chrome-launcher` were added as devDependencies of niche-admin only.
- The seeded admin backend lists only `http://localhost:3200` and `3201` in `CORS_ORIGINS`; any other frontend port fails CORS.
- CSP: the admin sends `frame-ancestors/base-uri/object-src/form-action` only. A full `script-src` needs a nonce setup in Next.js (later hardening).

## Redesign gate (console direction)
Shell (grouped sidebar with icons, topbar, Ctrl/Cmd+K command palette, mobile off-canvas nav), dashboard (KPI strip with sparklines, recent orders, needs-attention, charts) and order details (two-column, timeline, stock reservation note) rebuilt on `@niche/ui` (`createPreferencesScript('console')`, Inter / IBM Plex Sans Arabic via next/font, Tag replaces .badge). Screenshots in `design/gate/`. Other screens inherit the new tokens, tables and kit but are not redesigned yet.
Status: 177 unit tests at 100% coverage, 262 Playwright tests green (`--ignore-snapshots`; macOS snapshots must be regenerated).

### Gate decisions
- No low-stock block on the dashboard: no endpoint exists.
- Local back link in PageHeader and a local Sparkline; Tag success ink darkened locally for AA.

### Ui requests
Timeline items with tone/rich content; PageHeader back link + meta slot; Tag className/neutral dot and darker inks; sparkline/area chart; table, tabs and shell (sidebar, topbar, command palette) components; dense button size (2.25rem); Icon flip prop. API: low-stock endpoint.

## Redesign rollout (all screens)
All screens use PageHeader, Tag, dense DataList, chips, field-grid forms and skeleton/empty/error/success states in the console direction.

### Rollout decisions
- Quick-filter chips (status) instead of tabs on the orders list: reversible, uses the existing `status` filter.
- No bulk actions on orders: the API has no bulk endpoint. Add a selection column and bulk bar once one exists.
- Low-stock dashboard block still skipped (no endpoint).

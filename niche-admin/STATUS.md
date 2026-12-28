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
- [ ] A-14 Unit and component tests (100% coverage threshold)
- [ ] A-15 Playwright: every screen and critical flow, ar and en, mobile and desktop, both themes, snapshots
- [ ] A-16 Integration tests against the real dev backend
- [ ] A-17 Web Vitals and Lighthouse budgets enforced in tests; new-deployment detection

## Next
Phase 2 on branch `admin`: A-13 mock data first, then every screen A-02 to A-11 on the shared table and form components (A-12), then tests (A-14, A-15), integration (A-16) and budgets (A-17).

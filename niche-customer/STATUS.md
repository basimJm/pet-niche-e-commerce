# Customer website status

## Done
C-01 skeleton on branch `foundation` (not merged): `/ar` `/en` routing, brand config, themes, header, home (banners, categories, best sellers, new arrivals, recommended), catalog list, product page, SEO basics (hreflang, sitemap, robots, Product JSON-LD), mock data for the catalog, OpenNext config, unit and Playwright tests (ar/en, mobile/desktop, light/dark, axe). Design direction `hearth` is final (D-01). The backend contract is complete except the gaps below: see [../niche-backend/STATUS.md](../niche-backend/STATUS.md).

## Screens and endpoints (contracts: [../docs/api/index.md](../docs/api/index.md))
All routes live under `/ar` and `/en`. Public screens are server-rendered.

| # | Screen | Auth | Endpoints |
| --- | --- | --- | --- |
| S1 | Home: banners, categories, best sellers, new arrivals, recommended | no | `GET /customer/banners`, `/categories`, `/products/new-arrivals`; `/products/best-sellers`, `/products/recommended` (G1, G2 done) |
| S2 | Catalog and category: filters, sort, pagination | no | `GET /customer/products`, `/categories/:idOrSlug` |
| S3 | Product: gallery, video, variants, quantity, add to cart, buy now, reviews, related | no (actions need login) | `GET /customer/products/:idOrSlug`, `/related`, `/reviews`; `POST /customer/cart/items`; `PUT /products/:id/reviews/me` |
| S4 | Search: autocomplete, recent, popular, results, no results | optional | `GET /customer/search`, `/search/suggestions`, `/search/popular`, `/search/recent`; `DELETE /search/recent[/:id]` |
| S5 | Login and register: phone, OTP, first and last name | no | `POST /customer/auth/otp/request`, `/otp/verify`, `/register/complete`, `/refresh`, `/logout`, `/logout-all` |
| S6 | Cart | yes | `GET/DELETE /customer/cart`, `POST /cart/items`, `PATCH/DELETE /cart/items/:variantId` |
| S7 | Checkout and success | yes | `GET /customer/addresses`, `/locations/cities`, `/locations/cities/:id/areas`, `POST /customer/addresses`, `POST /customer/orders` (`Idempotency-Key`) |
| S8 | My orders, order detail and tracking, cancel | yes | `GET /customer/orders`, `/orders/:idOrNumber`, `POST /orders/:idOrNumber/cancel` |
| S9 | Account: profile, addresses | yes | `GET/PATCH /customer/me`, addresses CRUD, `POST /addresses/:id/default` |
| S10 | Wishlist | yes | `GET/POST /customer/wishlist`, `DELETE /wishlist/:productId` |
| S11 | Notifications | yes | `GET /customer/notifications`, `/unread-count`, `POST /:id/read`, `/read-all` |
| S12 | My reviews | yes | `GET /customer/reviews`, `/products/:idOrSlug/reviews/me` |
| S13 | Static pages (7) | no | `GET /customer/pages`, `/pages/:slug` (Markdown, rendered without raw HTML) |
| S14 | 404, 500, offline, maintenance states | no | `GET /health` |

## Backend gaps
B-01 (done, merged in PR #3): OpenAPI now declares every path parameter; the typed client was regenerated and the cast removed.
G1 (best sellers), G2 (recommended) and G3 (typed response schemas for every operation) are done on branch `server`; the typed client is generated from the OpenAPI documents.

## Pending tasks
Shared package tasks are in [../packages/STATUS.md](../packages/STATUS.md).
- [x] C-01 App skeleton, i18n routing `/ar` `/en`, brand config, themes (after foundation)
- [x] C-02 Layout: header, footer, mobile nav, search bar, theme and language switch
- [x] C-03 S1 Home (API: banners, categories, new arrivals; best sellers and recommended after G1, G2)
- [x] C-04 S2 Catalog and category (API: products, categories)
- [x] C-05 S3 Product page and reviews (API: product, related, reviews, review upsert)
- [x] C-06 S4 Search (API: search, suggestions, popular, recent)
- [x] C-07 S5 Auth (API: OTP request, verify, register, refresh, logout); session restore on load
- [x] C-08 S6 Cart (API: cart); update the UI after every mutation
- [x] C-09 S7 Checkout (API: addresses, locations, orders with Idempotency-Key, `expectedTotal`)
- [x] C-10 S8 Orders and tracking (API: orders, cancel); customer-facing status labels
- [x] C-11 S9 Account and addresses (API: me, addresses)
- [x] C-12 S10 Wishlist (API: wishlist)
- [x] C-13 S11 Notifications (API: notifications)
- [x] C-14 S12 My reviews
- [x] C-15 S13 Static pages with safe Markdown (API: pages)
- [x] C-16 S14 Error, offline, maintenance states; new-deployment detection
- [x] C-17 SEO: hreflang, metadata, sitemap, robots, structured data (Product, BreadcrumbList, Organization)
- [x] C-18 Mock data and handlers for every endpoint above, all states (mock environment only)
- [x] C-19 Unit and component tests (100% coverage threshold)
- [x] C-20 Playwright: every screen and critical flow, ar and en, mobile and desktop, both themes, snapshots
- [ ] C-21 Integration tests against the real dev backend
- [ ] C-22 Lighthouse and Web Vitals budgets enforced in tests

## Next
Phase 2 done (C-02..C-20). Later phases: integration against the real backend (C-21), budgets (C-22).

Tests: 226 unit and component tests at 100% coverage; 253 Playwright tests (1 desktop-only hover test skipped on mobile by design) across ar/en, mobile/desktop, light/dark with axe and macOS snapshots.

## Decisions
Each: question, choice, why, how to change.
- Token storage: access token only in memory; session restored from the httpOnly refresh cookie on mount. Safest; no localStorage. Change in `infrastructure/auth-gateway` and `AppProviders`.
- Private pages are client-guarded (`RequireAuth`) and redirect guests to `/login?next=` (validated by `safeNext`). After a deliberate sign-out status `left` prevents bouncing back to login.
- Guests adding to cart or wishlist are sent to login with `next`, nothing is stored locally. Reversible: local guest cart would need a merge endpoint.
- Filters are server-rendered links plus a GET form; price typed in JOD is converted to fils; filtered and search variants are `noindex`.
- Category and product pages live outside `(listing)` so unknown ones return a real 404 and have no loading.tsx.
- `LinkInterceptor` routes internal anchors through the Next router so the in-memory token survives (`data-reload` opts out).
- Deployment detection: BUILD_ID inlined, `/api/version` polled and on visibilitychange; a banner offers reload, auto-reload only on route change when no `form[data-dirty="true"]` exists.
- Idempotency-Key per distinct checkout payload, reset after a definitive answer. The checkout notes field is dropped (ConfirmOrderDto has none).
- Reviews list state lives in `rsort/rrating/rpage` query params.
- "My reviews" edit links to the product page `#reviews` (own-review API has no product name or slug).
- Markdown subset: no raw HTML, no images, only safe-scheme links.
- Sitemap lists at most `settings.sitemapProducts` (50) products (listing page cap).
- Browser mock scenario is selected with `?mock=ok|empty|error` (stored in sessionStorage); the mock accepts a product id or a slug.
- Address limit: UI shows a hint; the API limit is authoritative.

## Shared requests
- `packages/ui`: ProductCard and ButtonLink should accept a link component or slot; ProductCard needs a corner-action slot (wishlist heart).
- `packages/api-client`: `unwrap`/`unwrapPage` should expose endpoint-specific `meta` (local `withMeta` workaround).
- Backend: own-review items should include product name and slug.
- Backend: bulk product-slugs endpoint for the sitemap (listing capped at 50 per page).
- Tooling: `@testing-library/user-event` is not a devDependency; a local `fireEvent` wrapper (`src/testing/user.ts`) is used.

## Unfinished or untested
- C-21 and C-22 intentionally not started. Nothing runs against a real backend yet.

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
B-01 (open): OpenAPI lacks path parameters for about 10 operations, so `GET /customer/products/{idOrSlug}` has no typed `path`; the gateway casts it (see `src/infrastructure/catalog-gateway.ts`).
G1 (best sellers), G2 (recommended) and G3 (typed response schemas for every operation) are done on branch `server`; the typed client is generated from the OpenAPI documents.

## Pending tasks
Shared package tasks are in [../packages/STATUS.md](../packages/STATUS.md).
- [x] C-01 App skeleton, i18n routing `/ar` `/en`, brand config, themes (after foundation)
- [ ] C-02 Layout: header, footer, mobile nav, search bar, theme and language switch
- [ ] C-03 S1 Home (API: banners, categories, new arrivals; best sellers and recommended after G1, G2)
- [ ] C-04 S2 Catalog and category (API: products, categories)
- [ ] C-05 S3 Product page and reviews (API: product, related, reviews, review upsert)
- [ ] C-06 S4 Search (API: search, suggestions, popular, recent)
- [ ] C-07 S5 Auth (API: OTP request, verify, register, refresh, logout); session restore on load
- [ ] C-08 S6 Cart (API: cart); update the UI after every mutation
- [ ] C-09 S7 Checkout (API: addresses, locations, orders with Idempotency-Key, `expectedTotal`)
- [ ] C-10 S8 Orders and tracking (API: orders, cancel); customer-facing status labels
- [ ] C-11 S9 Account and addresses (API: me, addresses)
- [ ] C-12 S10 Wishlist (API: wishlist)
- [ ] C-13 S11 Notifications (API: notifications)
- [ ] C-14 S12 My reviews
- [ ] C-15 S13 Static pages with safe Markdown (API: pages)
- [ ] C-16 S14 Error, offline, maintenance states; new-deployment detection
- [ ] C-17 SEO: hreflang, metadata, sitemap, robots, structured data (Product, BreadcrumbList, Organization)
- [ ] C-18 Mock data and handlers for every endpoint above, all states (mock environment only)
- [ ] C-19 Unit and component tests (100% coverage threshold)
- [ ] C-20 Playwright: every screen and critical flow, ar and en, mobile and desktop, both themes, snapshots
- [ ] C-21 Integration tests against the real dev backend
- [ ] C-22 Lighthouse and Web Vitals budgets enforced in tests

## Next
Phase 2 on branch `customer`: build every screen C-02 to C-18, then tests (C-19, C-20), integration (C-21) and budgets (C-22).

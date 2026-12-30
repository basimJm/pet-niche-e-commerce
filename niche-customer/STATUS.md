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
- Internal links use `next/link` through `AppLink` (`presentation/links.tsx`, passed as `LinkComponent` to the shared ui) so the in-memory token survives client navigation. `LocaleSwitch` and `ServerError` stay plain anchors on purpose (`data-reload`, full reload).
- Deployment detection: BUILD_ID inlined, `/api/version` polled and on visibilitychange; a banner offers reload, auto-reload only on route change when no `form[data-dirty="true"]` exists.
- Idempotency-Key per distinct checkout payload, reset after a definitive answer. The checkout notes field is dropped (ConfirmOrderDto has none).
- Reviews list state lives in `rsort/rrating/rpage` query params.
- "My reviews" shows the product name linked to `/products/{slug}#reviews`; if the product is gone (null name/slug) it shows `reviews.unavailable` and no Edit link.
- Markdown subset: no raw HTML, no images, only safe-scheme links.
- Sitemap pages through `/customer/sitemap/products` (`settings.sitemapPageSize` 5000, `application/sitemap.ts`); on a failure it keeps the pages already read (partial list beats no sitemap). Change the page size in `infrastructure/settings.ts`.
- Product page: the product and category are awaited first (unknown slug = real 404, no loading.tsx); related products and reviews stream behind `Suspense` with `SectionSkeleton`.
- Catalog cache: tag `catalog`, 60 s, used by banners, categories, static pages and the sitemap; product, listing, search, price and stock stay `no-store`. `POST /api/revalidate` (header `x-revalidate-secret`, no body, env `REVALIDATE_SECRET` server-only) expires the tag: 200 with the secret, 403 wrong or missing, 503 when no secret is configured (closed). The backend outbox calls it (its `REVALIDATE_URL`=`https://<site>/api/revalidate`, same `REVALIDATE_SECRET`, at least 16 chars) after banner, category, product or page changes. Contract logic is `application/revalidate.ts` (unit tested). Where the site runs on several instances, each needs the call (per-instance cache).
- Security headers and CSP live in `security-headers.ts` (origins from env). Scripts allow `'unsafe-inline'` because a nonce would make every page dynamic; change by adding a proxy nonce if SSG/caching is given up. HSTS only in production builds.
- Perf budgets (`perf/budgets.mjs`): perf >= 90, LCP < 2.5 s, CLS < 0.1, TBT < 200 ms as the lab proxy for INP (Lighthouse cannot measure INP without input).
- Integration tests (`integration/`) and the dev smoke (`e2e-dev/`) run only against a real backend (`BACKEND_URL`, `.env.dev`); they are skipped otherwise so CI stays green.
- Browser mock scenario is selected with `?mock=ok|empty|error` (stored in sessionStorage); the mock accepts a product id or a slug.
- Address limit: UI shows a hint; the API limit is authoritative.

## Shared requests
None open. Resolved and adopted: ui `LinkComponent`/`cornerAction`, typed `unwrapPage` meta, review `productName`/`productSlug`, sitemap endpoint. No API mismatch found by the integration suite.
- Tooling: `@testing-library/user-event` is not a devDependency; a local `fireEvent` wrapper (`src/testing/user.ts`) is used.

## Task 2 (C-21, C-22)
- C-21 done: `pnpm test:integration` (12 tests, `BACKEND_URL=http://localhost:3110`, seeded customer instance; customers +962799000001..05, OTP 123456) covers catalog, product, search, OTP login, refresh/session, cart, address, order with Idempotency-Key, cancel, wishlist, reviews. `pnpm test:dev-smoke` (needs `.env.dev`, `pnpm build:dev`, port 3101; do not run together with `pnpm e2e`) covers home > product > cart > checkout > cancel.
- C-22 done: streaming product page with real 404 (verified with curl on the production build, also under `MOCK_SCENARIO=slow`); `pnpm test:perf` (Lighthouse mobile on port 3105 after `pnpm build:mock`): all four pages perf 100, LCP about 0.77 s, CLS 0, TBT 0. Gallery thumbnails are no longer lazy (they became the LCP element at 3.6 s). Axe runs on every screen in `e2e/screens.spec.ts` and `states.spec.ts`; `e2e/security.spec.ts` checks headers, no cost/supplier fields, no tokens in storage.
- Totals: 231 unit tests at 100% coverage; 266 Playwright tests.

## Cloudflare resources (Task 4)
`deploy/cloudflare/` only; the Node and mock builds do not import it. OpenNext 1.21.2 setup: R2 incremental cache (`NEXT_INC_CACHE_R2_BUCKET`), Durable Object queue `DOQueueHandler` (`NEXT_CACHE_DO_QUEUE`, class exported by the generated worker), D1 tag cache `d1NextTagCache` (`NEXT_TAG_CACHE_D1`, table `revalidations` created by the deploy command) and the self-reference service binding `WORKER_SELF_REFERENCE`. `revalidateTag(tag, { expire: 0 })` from `POST /api/revalidate` writes to the D1 tag cache and the next request refetches. No regional cache (it could serve a revalidated entry for up to a minute) and no cache purge. Placeholders in `wrangler.jsonc`: `replace-with-r2-bucket-name`, `replace-with-d1-database-name`, database_id all zeros. Nothing was deployed; `cf:build` passes.
To change: switch the tag cache to `doShardedTagCache` for high load, or add `withRegionalCache` plus cache purge on a zone.

## Unfinished or untested
- Perf was measured only on the mock build (no network backend latency).

## Redesign gate (home + product)

Status: home page, product page, header, announcement bar, footer and a cart drawer are redesigned (meadow theme, wildone-style editorial layout, local photos). Other screens keep the old markup but inherit the new tokens and fonts.

- Hero (photo + sage panel), value strip, 8 photo category tiles, product rails (swipe on phones) / grids, second-image hover on cards, scroll reveals, add-to-cart check feedback + live region + cart drawer (`presentation/cart/`, store in `drawer-store.ts`), perks and delivery accordion, sticky buy box, true RTL.
- New CSS: `app/styles/{chrome,home,product}.css`. Fonts via next/font mapped in `globals.css`.
- Review screenshots: `design/gate/` (`node design/gate.mjs`, `BASE=http://localhost:3105`).
- Not done in the gate: mobile sticky add-to-cart bar, accordions for product details, visual snapshots (not regenerated; run `pnpm e2e:update` after sign-off).

### Decisions (gate)
- Arabic display face: Noto Serif Arabic is missing from this Next version's font list, so `Noto Naskh Arabic` is used. Change: swap in `src/app/[locale]/layout.tsx` once available.
- Cart link in the header opens the drawer on a plain click; ctrl/cmd/shift-click still goes to `/cart`. Change: remove the `onClick` in `HeaderActions.tsx`.
- Footer wordmark is drawn with a CSS pseudo-element so it is not text for contrast checks (decorative).
- Mock fixtures: 23 products, 8 categories, local photos with `@480/@900` variants; second image travels as `urls.hover` on the mock media.

### Shared requests (gate)
- API: `CustomerProductCard` has one `image` only. Request an optional second image (e.g. `secondImage` or `images[]`) for the hover crossfade; mocks use `urls.hover` today.
- `packages/core` `brand.fonts` still names Cairo/Nunito (outdated vs D-15).
- `public/mock/photos` ships in every build; `test:mock-exclusion` may need to allow or exclude it.

## Screens redesign (all remaining screens)

Status: catalog, category, search, cart, checkout, orders list/detail (track card), account (icon hub), addresses, wishlist, notifications, my reviews, login/OTP (split sage panel), content pages, 404/error and empty/error states use the same meadow design. Product page gains the mobile sticky buy bar and details/delivery/returns accordions.

- New: `src/presentation/PageHeading.tsx` (shared page title with back link and lead) and `src/app/styles/pages.css` (imported last in `globals.css`). Review screenshots: `node design/screens.mjs [locale] [width] [theme] [filter]` (`BASE=http://localhost:3000`) into `design/screens/`.
- Tests: 244 unit tests at 100% coverage; 267 Playwright tests (ar/en, mobile/desktop, light/dark, axe) with regenerated macOS snapshots; `test:perf` green.
- Perf fixes found on the way: no opacity-from-0 animation on the hero text and the gallery image (it delayed LCP in lab runs), cards use the `thumb` size, Arabic fonts load fewer weights, and `test:perf` now discards a warm-up run and judges the median of 3 runs per page (`PERF_RUNS`).

### Decisions (screens)
- Buy bar button label is "Quick add" (not "Add to cart") to avoid duplicate accessible names and label-in-name issues. Change: `product.quickAdd` in i18n.
- Auth split panel is decorative (aria-hidden). Chips scroll horizontally on phones instead of wrapping. Change: `.chips` in `pages.css`.
- Unread notifications use the sage background with the time in full text colour for AA contrast.
- Lab perf uses median of 3 after a warm-up because single Lighthouse runs jitter between text and image LCP. Change: `PERF_RUNS`.

### Shared requests (screens)
- ProductCard (`packages/ui`) renders every image with `loading="lazy"`; request a `priority` prop (eager + `fetchPriority="high"`) for the first above-the-fold cards.

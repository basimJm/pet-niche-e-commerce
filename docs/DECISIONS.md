# Decisions

Decisions taken autonomously (owner's standing instruction). Each entry: the question, what was chosen, why, the alternatives, and how to change it. Numbers are stable; the owner answers by number.

## D-01 Design direction
- Question: which of the three design directions (hearth, pop, meadow)?
- Chosen: `hearth` (owner's instruction). The other two and the preview switcher were removed.
- Why: owner choice. Alternatives: pop, meadow (screenshots kept outside the repo).
- Change: add a `[data-direction='x']` token block in `packages/ui/src/styles.css`, add `x` to `DIRECTIONS` in `packages/ui/src/tokens.ts`, set `DEFAULT_DIRECTION` in `packages/ui/src/preferences.ts`.

## D-02 Cloudflare adapter
- Question: OpenNext or vinext for Cloudflare Workers?
- Chosen: OpenNext plus a standard Node standalone build (`pnpm build:node`).
- Why: OpenNext runs the official `next build`; the Node build keeps the host replaceable. Cloudflare now recommends vinext for new apps, so revisit it before launch.
- Alternatives: vinext (Vite reimplementation of the Next API, younger).
- Change: only `niche-*/deploy/cloudflare/` and the `cf:*` scripts are adapter specific. See [deployment.md](deployment.md).

## D-03 Standalone Node output copies static assets
- Question: Next standalone output omits `.next/static` and `public`; who copies them?
- Chosen: `scripts/standalone-assets.mjs`, run at the end of `build:node`, with a test.
- Why: without it the Node build serves unstyled pages (found by serving the build). Alternative: copy in the Dockerfile or CI of the host. Change: remove the script call from `build:node` and copy in the host pipeline.

## D-04 Secret scan
- Question: no gitleaks installed; how to scan for secrets locally and in CI?
- Chosen: `scripts/secret-scan.mjs` (`pnpm test:secrets`): patterns for private keys, cloud and GitHub tokens, JWTs, URIs with passwords and long assigned secrets, over tracked and untracked non-ignored files. Fixtures are allowed with a `secret-scan:allow` comment.
- Why: no extra dependency, runs offline, has its own tests. Alternative: gitleaks in CI. Change: add the gitleaks action next to the `test:secrets` step in `.github/workflows/frontend.yml`.

## D-05 Visual snapshots in CI
- Question: Playwright snapshots are generated on macOS; fonts differ on Linux.
- Chosen: CI runs Playwright with `--ignore-snapshots` (behaviour and axe checks); snapshots are verified locally.
- Why: avoids permanent false failures. Alternative: generate Linux snapshots in CI and commit them. Change: drop the flag and add platform snapshots.

## D-06 Worktrees location
- Chosen: agent worktrees live in `.worktrees/` inside the repository (git-ignored), so nothing is created or deleted outside the project.
- Alternative: a sibling folder. Change: `git worktree move`.

## D-07 Who owns mocks and texts
- Question: parallel agents may not edit `packages/`, but both apps need their own mock routes and texts.
- Chosen: the shared package keeps only the generic mock engine (`@niche/api-client/mocks`) and the `common` messages plus `createI18n`; each app owns `src/mocks/` and `src/i18n/`.
- Why: no cross-app edit conflicts and no cross-app leakage of admin or customer data into the other build. Alternative: all mocks and texts in `packages/`, which makes every screen a shared change. Change: move a folder into `packages/` and re-export it.

## D-08 App-local components first
- Chosen: apps build screen components locally (`src/presentation/`); when both apps need the same component, the orchestrator promotes it into `packages/ui` in a separate PR (hardening phase).
- Why: avoids blocking the agents on shared changes. Alternative: design every shared component up front.


## D-09 user-event dependency
- Question: both apps asked for `@testing-library/user-event` as a shared dev dependency.
- Chosen: not added; apps keep their small local wrapper around `fireEvent`.
- Why: fewer dependencies, tests already pass at 100%. Alternative: add it to each app's devDependencies. Change: `pnpm --filter ./niche-* add -D @testing-library/user-event` and replace the wrapper.

## D-10 Frontend decisions recorded in the app STATUS files
- The per-app choices made during phases 2-4 (money input in JOD parsed to fils, in-memory access token with cookie refresh, client-side guards for private pages, restricted safe-Markdown subset, sitemap paging, version-watcher reload rules, Lighthouse budgets) live in the "Decisions" sections of [../niche-admin/STATUS.md](../niche-admin/STATUS.md) and [../niche-customer/STATUS.md](../niche-customer/STATUS.md). Each states the alternative and how to change it.

## D-11 CSP allows inline scripts
- Chosen: `script-src 'unsafe-inline'`; other headers (nosniff, frame deny, referrer, permissions, HSTS in production) are strict.
- Why: a nonce makes every page dynamic and defeats catalog caching. Alternative: nonce-based CSP with dynamic rendering. Change: `security-headers.ts` in each app.

## D-12 Integration tests are opt-in
- Chosen: `pnpm test:integration` and the dev smoke run only with `BACKEND_URL` set against a seeded local backend (ports 3110 customer, 3111 admin); CI runs mock tests only.
- Why: CI has no MongoDB replica set, Redis or Typesense. Alternative: CI services for the full stack. Change: add services to the workflows.

## D-13 Backend e2e stays local
- Chosen: `backend.yml` runs lint, typecheck, unit and build; e2e is run locally.
- Why: it needs a replica set, Redis and Typesense on fixed ports. Alternative: containerised services in CI.

## D-14 Backend defaults needing a production decision
- `SWAGGER_ENABLED` (default true), `RATE_LIMIT_FAIL_OPEN` (default true) and `TRUST_PROXY` (default false) are left unchanged; set them per `niche-backend/PRODUCTION.md` (disable Swagger, set the proxy trust, choose fail-closed if preferred).

## D-15 Redesign: directions, fonts and ownership of the design system
- Question: how to replace the poor first UI without breaking the working logic, API client and tests.
- Chosen: two directions in `packages/ui` (`meadow` customer, `console` admin), written in [design-system.md](design-system.md). Fonts: Fraunces and Noto Serif Arabic for customer display, Inter and IBM Plex Sans Arabic for body. Direction is fixed per app (`createPreferencesScript`); users only choose light or dark. Direction `hearth` is removed. Only the orchestrator edits `packages/ui`; app agents request additions.
- Why: calm editorial store and dense neutral admin need different density, radius and type. Alternative: one direction with theme variants. Change: edit `theme-*.css` and `docs/design-system.md`, or pass another direction to `createPreferencesScript`.

## D-16 Perf harness judges the median of 3 runs
- Chosen: `test:perf` discards a warm-up run and uses the median of 3; budgets (LCP < 2.5s, CLS < 0.1, score 90+) are unchanged.
- Why: single cold runs were flaky on shared CI hardware. Alternative: loosen budgets. Change: the run count in each app's perf script.

## D-17 Admin orders list uses quick filter chips, no bulk actions
- Chosen: status chips instead of tabs; no bulk actions because the API has no bulk endpoint.
- Why: matches the API. Alternative: add a bulk endpoint on the server first. Change: add the endpoint, regenerate the client, then add row selection.

## D-18 Open UI kit and API requests
- Pending: `ProductCard` `priority` prop, second card image field (hover uses mock `urls.hover`), low-stock endpoint for the dashboard, admin Timeline/PageHeader/Tag/chart/dense-button additions, stale `brand.fonts` in `packages/core`.
- Why deferred: none block the redesign. Change: add to `packages/ui` via a `shared/` PR; route API items to the server agent.

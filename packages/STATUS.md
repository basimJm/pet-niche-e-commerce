# Shared packages status (`packages/ui`, `packages/core`, `packages/api-client`)

Owned by the foundation phase and by separate PRs afterwards. The app agents never edit `packages/`; they report needed changes.

## Done
On branch `foundation` (not merged yet): P-01 to P-07, P-09. `core`, `ui` and `api-client` have 100% coverage; the generated API types are the only excluded files. The preferences control (theme and direction) lives in `ui` and is shared by both apps. Backend gap B-01 is fixed (PR #3); the client was regenerated from the new OpenAPI.

## Pending tasks
- [x] P-01 pnpm workspace, TypeScript strict base config, lint, format, scripts (`lint`, `typecheck`, `test`, `build`, `e2e`)
- [x] P-02 `core`: validated config per environment (mock, dev, prod), brand config (white label), errors mapped from API error codes, i18n: shared `common` messages, `createI18n` and `messageKeys` (each app extends them in `src/i18n`, with its own same-keys test), money (fils to JOD, 3 decimals) and date (Asia/Amman) formatting
- [x] P-03 `api-client`: types generated from `niche-backend/docs/openapi/*.json`; response types (see G3 in [../niche-customer/STATUS.md](../niche-customer/STATUS.md)); envelope and error handling; auth with in-memory access token, cookie refresh, one shared refresh for concurrent calls
- [x] P-04 `api-client`: mock adapter following the contract, all states; excluded from dev and prod builds, with a test that fails otherwise (`pnpm test:mock-exclusion`; the shared engine lives in `api-client/mocks`; each app owns its routes and fixtures in `src/mocks/`, see D-07)
- [x] P-05 `ui`: design tokens (colors, type, spacing, radius, shadows, motion), light and dark themes, RTL, base components, reduced-motion rules (transform and opacity only), accessibility checks
- [x] P-06 Two app skeletons, `.env.example` files, CI scripts, Playwright and Vitest setup with the 100% threshold
- [x] P-07 Deployment config: standard Node build and Cloudflare (adapter kept in deployment config only)
- [x] P-08 Design direction: `hearth` chosen (see [../docs/DECISIONS.md](../docs/DECISIONS.md) D-01); the other two and the switcher were removed
- [x] P-09 Caching rules and deployment docs: [../docs/caching.md](../docs/caching.md), [../docs/deployment.md](../docs/deployment.md)
- [x] P-10 Phase 2 shared requests: `ProductCard`/`ButtonLink` accept `LinkComponent` (router link), `ProductCard` has a `cornerAction` slot, `unwrapPage<T, M>` types extra `meta` fields, light-theme `primary` and `success` darkened for AA contrast on `surface-2`. `@testing-library/user-event` not added (see D-09).
- [x] P-11 Redesign design system (branch `shared/design-system`): directions `meadow` (customer) and `console` (admin), new tokens, icons, buttons, forms, `ProductCard` with second photo and quick action, `Reveal`, `Drawer`, admin primitives; see [../docs/design-system.md](../docs/design-system.md). `hearth` removed; apps must call `createPreferencesScript('console')` (admin) and map fonts to `--font-display-latin`, `--font-display-arabic`, `--font-body`.

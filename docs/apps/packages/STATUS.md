# Shared packages status (`packages/ui`, `packages/core`, `packages/api-client`)

Owned by the foundation phase and by separate PRs afterwards. The app agents never edit `packages/`; they report needed changes.

## Done
Nothing yet. Plan waits for the owner's approval.

## Pending tasks
- [ ] P-01 pnpm workspace, TypeScript strict base config, lint, format, scripts (`lint`, `typecheck`, `test`, `build`, `e2e`)
- [ ] P-02 `core`: validated config per environment (mock, dev, prod), brand config (white label), errors mapped from API error codes, i18n (ar, en) with a same-keys test, money (fils to JOD, 3 decimals) and date (Asia/Amman) formatting
- [ ] P-03 `api-client`: types generated from `niche-backend/docs/openapi/*.json`; response types (see G3 in [../customer/STATUS.md](../customer/STATUS.md)); envelope and error handling; auth with in-memory access token, cookie refresh, one shared refresh for concurrent calls
- [ ] P-04 `api-client`: mock adapter following the contract, all states; excluded from dev and prod builds, with a test that fails otherwise
- [ ] P-05 `ui`: design tokens (colors, type, spacing, radius, shadows, motion), light and dark themes, RTL, base components, reduced-motion rules (transform and opacity only), accessibility checks
- [ ] P-06 Two app skeletons, `.env.example` files, CI scripts, Playwright and Vitest setup with the 100% threshold
- [ ] P-07 Deployment config: standard Node build and Cloudflare (adapter kept in deployment config only)
- [ ] P-08 Three design directions as working home and product pages with screenshots; owner chooses one
- [ ] P-09 Caching rules and deployment docs in `docs/`

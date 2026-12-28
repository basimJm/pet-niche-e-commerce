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

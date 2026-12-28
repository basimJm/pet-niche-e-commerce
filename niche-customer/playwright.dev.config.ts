import { defineConfig, devices } from '@playwright/test';

// Smoke tests against the real seeded dev backend (see STATUS.md). Needs `.env.dev` (API on :3110) and `pnpm build:dev`.
// The origin must be one the backend allows in CORS (3101 is on its list).
const PORT = 3101;

export default defineConfig({
  testDir: './e2e-dev',
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: { baseURL: `http://localhost:${PORT}`, ...devices['Desktop Chrome'] },
  webServer: { command: `pnpm exec next start -p ${PORT}`, url: `http://localhost:${PORT}/en`, reuseExistingServer: !process.env.CI, timeout: 120_000 },
});

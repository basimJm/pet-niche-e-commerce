import { defineConfig, devices } from '@playwright/test';

const PORT = 3201;

// Smoke test of `next dev` against the real seeded dev backend (copy .env.dev.example to .env.dev, point it at the backend).
// Needs ADMIN_SEED_EMAIL and ADMIN_SEED_PASSWORD in the environment; the backend must allow this origin in CORS_ORIGINS.
export default defineConfig({
  testDir: './e2e-dev',
  workers: 1,
  reporter: [['list']],
  use: { baseURL: `http://localhost:${PORT}` },
  projects: [{ name: 'dev', use: { ...devices['Desktop Chrome'] } }],
  webServer: { command: `pnpm exec dotenv -e .env.dev -- next dev -p ${PORT}`, url: `http://localhost:${PORT}/en/login`, reuseExistingServer: false, timeout: 180_000 },
});

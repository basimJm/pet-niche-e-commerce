import { defineConfig, devices } from '@playwright/test';

const MAIN = 3100;
const EMPTY = 3101;
const FAILING = 3102;
const start = (port: number, scenario: string) => ({
  command: `MOCK_SCENARIO=${scenario} pnpm start -p ${port}`,
  url: `http://localhost:${port}/ar`,
  reuseExistingServer: !process.env.CI,
  timeout: 120_000,
});

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  snapshotPathTemplate: '{testDir}/__screenshots__/{projectName}/{testFilePath}/{arg}{ext}',
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.02, animations: 'disabled' } },
  use: { baseURL: `http://localhost:${MAIN}`, trace: 'on-first-retry' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  // Run `pnpm build:mock` first; the servers serve the production build with mock data.
  webServer: [start(MAIN, 'ok'), start(EMPTY, 'empty'), start(FAILING, 'error')],
});

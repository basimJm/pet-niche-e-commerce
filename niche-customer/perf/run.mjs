// Runs Lighthouse (mobile emulation) against the production mock build served on its own port.
// Usage: pnpm build:mock && pnpm test:perf   (PERF_PORT overrides 3105, PERF_RUNS the runs per page (median, default 3), CHROME_PATH overrides the browser)
import { spawn } from 'node:child_process';
import { launch } from 'chrome-launcher';
import lighthouse from 'lighthouse';
import { chromium } from '@playwright/test';
import { judge, pages } from './budgets.mjs';

const port = Number(process.env.PERF_PORT ?? 3105);
const RUNS = Number(process.env.PERF_RUNS ?? 3);
const origin = `http://localhost:${port}`;

async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(`${origin}/api/version`)).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Server did not start on ${origin}`);
}

const server = spawn('pnpm', ['exec', 'next', 'start', '-p', String(port)], {
  stdio: 'ignore',
  env: { ...process.env, MOCK_SCENARIO: 'ok' },
});
let chrome;
let failed = false;
try {
  await waitForServer();
  chrome = await launch({
    chromePath: process.env.CHROME_PATH ?? chromium.executablePath(),
    chromeFlags: ['--headless=new', '--no-sandbox'],
  });
  for (const path of pages) {
    // Lab scores jitter (a run can catch the LCP candidate at a different paint), so the median of RUNS decides, as Lighthouse recommends.
    const runs = [];
    for (let i = 0; i < RUNS + 1; i++) {
      const { lhr } = await lighthouse(`${origin}${path}`, { port: chrome.port, output: 'json', logLevel: 'error', onlyCategories: ['performance'] });
      if (i > 0) runs.push(lhr); // the first run only warms the server and HTTP cache
    }
    runs.sort((a, b) => a.categories.performance.score - b.categories.performance.score);
    const { results, failures } = judge(runs[Math.floor(runs.length / 2)]);
    console.log(`${path}`, JSON.stringify(results));
    for (const f of failures) {
      failed = true;
      console.error(`  FAIL ${path}: ${f}`);
    }
  }
} finally {
  await chrome?.kill();
  server.kill();
}
process.exit(failed ? 1 : 0);

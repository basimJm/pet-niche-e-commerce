// Runs Lighthouse (mobile emulation) against the production mock build served on its own port.
// Usage: pnpm build:mock && pnpm test:perf   (PERF_PORT overrides 3105, CHROME_PATH overrides the browser)
import { spawn } from 'node:child_process';
import { launch } from 'chrome-launcher';
import lighthouse from 'lighthouse';
import { chromium } from '@playwright/test';
import { judge, pages } from './budgets.mjs';

const port = Number(process.env.PERF_PORT ?? 3105);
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
    const { lhr } = await lighthouse(`${origin}${path}`, { port: chrome.port, output: 'json', logLevel: 'error', onlyCategories: ['performance'] });
    const { results, failures } = judge(lhr);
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

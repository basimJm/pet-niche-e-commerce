import type { ChildProcess } from 'node:child_process';
import { chromium } from '@playwright/test';
import { launch, type LaunchedChrome } from 'chrome-launcher';
import lighthouse from 'lighthouse';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BUDGETS, PAGES, PORT } from './budgets';
import { startServer } from './server';

describe('performance budgets', () => {
  let server: ChildProcess;
  let chrome: LaunchedChrome;

  beforeAll(async () => {
    server = await startServer(PORT);
    chrome = await launch({ chromePath: chromium.executablePath(), chromeFlags: ['--headless=new', '--no-sandbox'] });
  });
  afterAll(async () => {
    await chrome?.kill();
    server?.kill();
  });

  it.each(PAGES)('%s stays within budget', async (path) => {
    const run = await lighthouse(
      `http://localhost:${PORT}${path}`,
      { port: chrome.port, output: 'json', logLevel: 'error', extraHeaders: { Cookie: 'admin_rt=mock-refresh' }, onlyCategories: ['performance', 'accessibility', 'best-practices'] },
    );
    const lhr = run?.lhr;
    expect(lhr, 'Lighthouse returned no result').toBeTruthy();
    if (!lhr) return;
    console.info(path, Object.fromEntries(Object.keys({ ...BUDGETS.scores, ...BUDGETS.metrics }).map((key) => [key, lhr.categories[key]?.score ?? Math.round(lhr.audits[key]?.numericValue ?? -1)])));
    for (const [category, min] of Object.entries(BUDGETS.scores)) expect(lhr.categories[category]?.score ?? 0, `${category} score`).toBeGreaterThanOrEqual(min);
    for (const [audit, max] of Object.entries(BUDGETS.metrics)) expect(lhr.audits[audit]?.numericValue ?? Infinity, audit).toBeLessThanOrEqual(max);
    const scripts = (lhr.audits['network-requests']?.details as { items?: { resourceType?: string; transferSize?: number }[] } | undefined)?.items ?? [];
    const bytes = scripts.filter((item) => item.resourceType === 'Script').reduce((sum, item) => sum + (item.transferSize ?? 0), 0);
    expect(bytes, 'script bytes').toBeLessThanOrEqual(BUDGETS.scriptBytes);
  });
});

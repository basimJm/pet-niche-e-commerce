import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const BASE = 'http://localhost:3201';
const out = new URL('./gate/', import.meta.url).pathname;
mkdirSync(out, { recursive: true });
const sizes = [390, 768, 1440, 1920];
const only = process.argv[2];
const browser = await chromium.launch();
for (const locale of ['en', 'ar']) {
  for (const [name, path] of [['dashboard', ''], ['order', '/orders/order-1'], ['orders', '/orders']]) {
    if (only && only !== name) continue;
    for (const width of sizes) {
      for (const theme of width === 1440 ? ['light', 'dark'] : ['light']) {
        const context = await browser.newContext({ viewport: { width, height: width < 800 ? 844 : 1000 }, deviceScaleFactor: 1 });
        await context.addCookies([{ name: 'admin_rt', value: 'mock-refresh', url: BASE }]);
        await context.addInitScript((t) => localStorage.setItem('niche-preferences', JSON.stringify({ theme: t })), theme);
        const page = await context.newPage();
        await page.goto(`${BASE}/${locale}${path}`);
        await page.waitForSelector('main h1');
        await page.waitForLoadState('networkidle');
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(400);
        await page.screenshot({ path: `${out}${name}-${locale}-${width}${theme === 'dark' ? '-dark' : ''}.jpg`, fullPage: true, type: 'jpeg', quality: 82 });
        await context.close();
      }
    }
  }
}
await browser.close();

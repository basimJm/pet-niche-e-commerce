// Screenshots home + product for the design gate. Usage: BASE=http://localhost:3105 node design/gate.mjs [quick]
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const base = process.env.BASE ?? 'http://localhost:3105';
const out = 'design/gate';
mkdirSync(out, { recursive: true });
const widths = process.argv[2] === 'quick' ? [1440] : [390, 768, 1440, 1920];
const pages = { home: '', product: '/products/dog-food' };
const browser = await chromium.launch();
for (const locale of ['en', 'ar']) {
  for (const theme of ['light', 'dark']) {
    for (const width of widths) {
      if (theme === 'dark' && width !== 1440) continue;
      const context = await browser.newContext({ viewport: { width, height: width < 700 ? 844 : 900 }, colorScheme: theme, reducedMotion: 'reduce' });
      await context.addInitScript((t) => localStorage.setItem('niche-preferences', JSON.stringify({ theme: t })), theme);
      const page = await context.newPage();
      for (const [name, path] of Object.entries(pages)) {
        await page.goto(`${base}/${locale}${path}`, { waitUntil: 'networkidle' });
        await page.waitForTimeout(400);
        await page.screenshot({ path: `${out}/${name}-${locale}-${theme}-${width}-fold.jpg`, type: 'jpeg', quality: 72 });
        await page.evaluate(async () => {
          for (let y = 0; y < document.body.scrollHeight; y += 500) {
            scrollTo(0, y);
            await new Promise((r) => setTimeout(r, 60));
          }
          scrollTo(0, 0);
        });
        await page.waitForTimeout(500);
        await page.screenshot({ path: `${out}/${name}-${locale}-${theme}-${width}.jpg`, type: 'jpeg', quality: 70, fullPage: true });
      }
      await context.close();
    }
  }
}
await browser.close();

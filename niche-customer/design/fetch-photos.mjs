// Downloads the chosen Unsplash photos (resized by the CDN) and reads author + page URL for LICENSES.md.
// Usage: node design/fetch-photos.mjs   (needs a headed Chromium: Unsplash blocks headless browsers)
import { chromium } from '@playwright/test';
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';

const cands = Object.assign({}, ...readdirSync('design/scratch').filter((f) => f.startsWith('candidates-')).map((f) => JSON.parse(readFileSync(`design/scratch/${f}`, 'utf8'))));
const SEL = JSON.parse(readFileSync('design/selection.json', 'utf8'));
mkdirSync('design/scratch/raw', { recursive: true });
const b = await chromium.launch({ headless: false, args: ['--disable-blink-features=AutomationControlled'] });
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36' });
const p = await ctx.newPage();
const meta = {};
for (const [name, ref] of Object.entries(SEL)) {
  const [key, idx] = ref.split(':');
  const item = cands[key][Number(idx)];
  const width = name.startsWith('p-') ? 1200 : 1600;
    await p.goto(`https://unsplash.com${item.slug}`, { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('script[type="application/ld+json"]', { state: 'attached', timeout: 30000 }).catch(() => {});
  const info = await p.evaluate(() => {
    const ld = JSON.parse(document.querySelector('script[type="application/ld+json"]')?.textContent ?? '{}');
    return { author: ld.author?.name ?? '', licenseUrl: ld.license ?? '', title: document.title };
  });
  meta[name] = { page: `https://unsplash.com${item.slug}`, ...info };
  console.log(name, info.author, info.licenseUrl);
}
writeFileSync('design/scratch/meta.json', JSON.stringify(meta, null, 1));
await b.close();

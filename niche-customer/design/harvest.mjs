// Collects candidate Unsplash search results (thumbnails + page slugs) for review. Output: design/scratch/candidates.json and thumbs.
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const QUERIES = JSON.parse(process.argv[2]);
mkdirSync('design/scratch/thumbs', { recursive: true });
const b = await chromium.launch({ headless: false, args: ['--disable-blink-features=AutomationControlled'] });
const p = await (await b.newContext({ viewport: { width: 1440, height: 1200 }, userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36' })).newPage();
const out = {};
for (const q of QUERIES) {
  const key = q.replace(/\s+/g, '-');
  await p.goto(`https://unsplash.com/s/photos/${key}?license=free`, { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('a[href^="/photos/"] img', { timeout: 40000 }).catch(() => {});
  for (let i = 0; i < 3; i++) { await p.mouse.wheel(0, 900); await p.waitForTimeout(700); }
  const items = await p.evaluate(() => {
    const seen = new Set();
    return [...document.querySelectorAll('a[href^="/photos/"]')].flatMap((a) => {
      const img = a.querySelector('img'); const slug = a.getAttribute('href');
      if (!img || seen.has(slug)) return [];
      seen.add(slug);
      const src = (img.currentSrc || img.src || '').split('?')[0];
      return src.includes('images.unsplash.com') ? [{ slug, src, alt: img.alt }] : [];
    }).slice(0, 14);
  });
  out[key] = items;
  for (const [i, it] of items.entries()) {
    const r = await p.context().request.get(`${it.src}?w=360&q=60&fm=jpg&fit=crop&h=360`).catch(() => null);
    if (r?.ok()) writeFileSync(`design/scratch/thumbs/${key}-${String(i).padStart(2, '0')}.jpg`, await r.body());
  }
  console.log(key, items.length);
}
writeFileSync(`design/scratch/candidates-${Date.now()}.json`, JSON.stringify(out, null, 1));
await b.close();

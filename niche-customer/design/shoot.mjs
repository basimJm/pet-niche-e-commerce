// Screenshots reference sites at 390 and 1440 px (jpg q70) and dumps computed design facts. Usage: node design/shoot.mjs <name> <url>
import { chromium } from '@playwright/test';
import { writeFileSync } from 'node:fs';

const [name, url] = process.argv.slice(2);
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const browser = await chromium.launch();
for (const width of [390, 1440]) {
  const ctx = await browser.newContext({ viewport: { width, height: width === 390 ? 844 : 900 }, userAgent: UA, deviceScaleFactor: 1, isMobile: width === 390 });
  const page = await ctx.newPage();
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForTimeout(Number(process.env.WAIT ?? 4000));
    for (const sel of ['button:has-text("Accept")', 'button:has-text("Allow all")', 'button:has-text("Got it")', '[aria-label="Close"]']) await page.locator(sel).first().click({ timeout: 800 }).catch(() => {});
    // scroll to trigger reveals
    const h = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < Math.min(h, 14000); y += 500) { await page.evaluate((v) => window.scrollTo(0, v), y); await page.waitForTimeout(250); }
    await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(800);
    const base = `design/references/${name}-${width}`;
    await page.screenshot({ path: `${base}-fold.jpg`, type: 'jpeg', quality: 70 });
    await page.screenshot({ path: `${base}-full.jpg`, type: 'jpeg', quality: 70, fullPage: true });
    if (width === 1440) {
      const facts = await page.evaluate(() => {
        const cs = (el) => getComputedStyle(el);
        const pick = (sel) => { const e = document.querySelector(sel); if (!e) return null; const s = cs(e); return { font: s.fontFamily, size: s.fontSize, weight: s.fontWeight, lh: s.lineHeight, ls: s.letterSpacing, color: s.color, bg: s.backgroundColor, transition: s.transition, radius: s.borderRadius }; };
        const css = [...document.styleSheets].flatMap((s) => { try { return [...s.cssRules].map((r) => r.cssText); } catch { return []; } });
        const durations = {}; const easings = {};
        for (const r of css) for (const m of r.matchAll(/transition[^;]*?:([^;]+)/g)) for (const d of m[1].matchAll(/(\d*\.?\d+m?s)\s+(cubic-bezier\([^)]*\)|ease[\w-]*|linear)?/g)) { durations[d[1]] = (durations[d[1]] || 0) + 1; if (d[2]) easings[d[2]] = (easings[d[2]] || 0) + 1; }
        const vars = css.filter((r) => r.startsWith(':root')).join(' ').slice(0, 2500);
        return { h1: pick('h1'), h2: pick('h2'), h3: pick('h3'), body: pick('body'), p: pick('p'), a: pick('a'), button: pick('button'), durations, easings, vars, title: document.title, sections: [...document.querySelectorAll('main > *, section')].slice(0, 40).map((e) => ({ tag: e.tagName, cls: String(e.className).slice(0, 60), h: Math.round(e.getBoundingClientRect().height), pad: cs(e).padding })) };
      });
      writeFileSync(`design/references/${name}-facts.json`, JSON.stringify(facts, null, 1));
    }
    console.log(name, width, 'ok', h);
  } catch (e) { console.log(name, width, 'FAILED', String(e).slice(0, 120)); }
  await ctx.close();
}
await browser.close();

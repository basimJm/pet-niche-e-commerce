// Screenshots every screen for design review. Usage: BASE=http://localhost:3105 node design/screens.mjs [locale] [width] [theme] [name-filter]
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const base = process.env.BASE ?? 'http://localhost:3105';
const [locale = 'en', width = '390', theme = 'light', only] = process.argv.slice(2);
const out = 'design/screens';
mkdirSync(out, { recursive: true });
const screens = {
  catalog: '/products',
  filtered: '/products?sort=price&minPrice=5&maxPrice=30',
  category: '/categories/dogs',
  search: '/search?q=dog',
  empty: '/search?q=zzzz',
  page: '/pages/about',
  notfound: '/nope',
  cart: '/cart',
  checkout: '/checkout',
  orders: '/orders',
  order: '/orders/ORD-000002',
  account: '/account',
  addresses: '/account/addresses',
  wishlist: '/wishlist',
  notifications: '/notifications',
  reviews: '/reviews',
};
const browser = await chromium.launch();
const w = Number(width);
const context = await browser.newContext({ viewport: { width: w, height: w < 700 ? 844 : 900 }, colorScheme: theme, reducedMotion: 'reduce' });
await context.addInitScript((t) => localStorage.setItem('niche-preferences', JSON.stringify({ theme: t })), theme);
const page = await context.newPage();
await page.goto(`${base}/${locale}/login?next=/${locale}`);
await page.locator('input[type="tel"]').fill('0791234567');
await page.locator('form.auth-card button[type="submit"]').click();
await page.locator('input[autocomplete="one-time-code"]').fill('123456');
await page.locator('form.auth-card button[type="submit"]').click();
await page.waitForURL((u) => !u.pathname.includes('/login'));
await page.goto(`${base}/${locale}/products/bed`);
await page.getByRole('button', { name: /add to cart|أضف إلى السلة/i }).click();
await page.waitForTimeout(800);
for (const [name, path] of Object.entries(screens)) {
  if (only && !name.includes(only)) continue;
  await page.goto(`${base}/${locale}${path}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 500) {
      scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 50));
    }
    scrollTo(0, 0);
  });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${out}/${name}-${locale}-${theme}-${width}.jpg`, type: 'jpeg', quality: 65, fullPage: true });
}
if (!only || 'login'.includes(only)) {
  const guest = await browser.newContext({ viewport: { width: w, height: w < 700 ? 844 : 900 }, colorScheme: theme, reducedMotion: 'reduce' });
  await guest.addInitScript((t) => localStorage.setItem('niche-preferences', JSON.stringify({ theme: t })), theme);
  const gp = await guest.newPage();
  await gp.goto(`${base}/${locale}/login`, { waitUntil: 'networkidle' });
  await gp.waitForTimeout(400);
  await gp.screenshot({ path: `${out}/login-${locale}-${theme}-${width}.jpg`, type: 'jpeg', quality: 65, fullPage: true });
}
await browser.close();

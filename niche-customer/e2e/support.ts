import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';
import { translate } from '../src/i18n';

export const LOCALES = ['ar', 'en'] as const;
export const THEMES = ['light', 'dark'] as const;
export const EMPTY_URL = 'http://localhost:3101';
export const FAILING_URL = 'http://localhost:3102';

/** Sets theme and design direction before the first paint, like a returning visitor. */
export async function prefer(page: Page, theme: 'light' | 'dark', direction = 'hearth') {
  await page.addInitScript(([t, d]) => localStorage.setItem('niche-preferences', JSON.stringify({ theme: t, direction: d })), [theme, direction]);
}

/** Waits for fonts and images so screenshots are stable. */
export async function settle(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForLoadState('networkidle');
}

export type Locale = (typeof LOCALES)[number];
export type Key = Parameters<typeof translate>[1];
/** The product's own words, so specs read in both languages without hardcoding texts. */
export const text = (locale: Locale, key: Key, params?: Record<string, string | number>) => translate(locale, key, params);

export const PHONE = '0791234567';
export const NEW_PHONE = '0771111111';
export const OTP = '123456';

export async function expectAccessible(page: Page) {
  // Entrance animations blend colors mid-flight and would produce false contrast results.
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined))));
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
}

/** Signs in through the real form (mock OTP), landing back on `next`. */
export async function signIn(page: Page, locale: Locale, next = `/${locale}`, phone = PHONE, settle = true) {
  await page.goto(`/${locale}/login?next=${encodeURIComponent(next)}`);
  await page.locator('input[type="tel"]').fill(phone);
  await page.locator('form.auth-card button[type="submit"]').click();
  await page.locator('input[autocomplete="one-time-code"]').fill(OTP);
  await page.locator('form.auth-card button[type="submit"]').click();
  if (settle) await page.waitForURL((url) => !url.pathname.includes('/login'));
  return phone;
}

/** Puts the first available option of a product in the cart through the UI. */
export async function addToCart(page: Page, locale: Locale, slug = 'dog-food') {
  await page.goto(`/${locale}/products/${slug}`);
  await expect(page.locator('a[href$="/account"]').first()).toBeAttached();
  await page.getByRole('button', { name: text(locale, 'product.addToCart') }).click();
  await expect(page.locator('.toast', { hasText: text(locale, 'product.added') })).toBeVisible();
}

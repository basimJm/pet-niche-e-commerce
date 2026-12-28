import type { Page } from '@playwright/test';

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

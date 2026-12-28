import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { LOCALES, THEMES, prefer, settle, signIn } from './support';

const SCREENS = [
  { name: 'dashboard', path: '' },
  { name: 'login', path: '/login', public: true },
  { name: 'categories', path: '/categories' },
  { name: 'banners', path: '/banners' },
  { name: 'locations', path: '/locations' },
  { name: 'suppliers', path: '/suppliers' },
  { name: 'delivery-companies', path: '/delivery-companies' },
] as const;

for (const locale of LOCALES) {
  for (const theme of THEMES) {
    for (const screen of SCREENS) {
      test(`${screen.name} ${locale} ${theme}: renders, is accessible and matches the snapshot`, async ({ page, context }) => {
        if (!('public' in screen)) await signIn(context);
        await prefer(page, theme);
        await page.goto(`/${locale}${screen.path}`);
        await settle(page);

        await expect(page.locator('html')).toHaveAttribute('lang', locale);
        await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr');
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

        const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
        expect(results.violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);

        await expect(page).toHaveScreenshot(`${screen.name}-${locale}-${theme}.png`, { fullPage: true });
      });
    }
  }
}

import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { LOCALES, THEMES, prefer, settle } from './support';

const SCREENS = [
  { name: 'home', path: '', heading: /./ },
  { name: 'catalog', path: '/products', heading: /./ },
  { name: 'product', path: '/products/dog-food', heading: /./ },
] as const;

for (const locale of LOCALES) {
  for (const theme of THEMES) {
    for (const screen of SCREENS) {
      test(`${screen.name} ${locale} ${theme}: renders, is accessible and matches the snapshot`, async ({ page }) => {
        await prefer(page, theme);
        await page.goto(`/${locale}${screen.path}`);
        await settle(page);

        await expect(page.locator('html')).toHaveAttribute('lang', locale);
        await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr');
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
        await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();

        const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
        expect(results.violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);

        await expect(page).toHaveScreenshot(`${screen.name}-${locale}-${theme}.png`, { fullPage: true });
      });
    }
  }
}

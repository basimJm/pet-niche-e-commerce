import { expect, test } from '@playwright/test';
import { EMPTY_URL, FAILING_URL, LOCALES } from './support';

for (const locale of LOCALES) {
  test(`empty data shows empty states (${locale})`, async ({ page }) => {
    await page.goto(`${EMPTY_URL}/${locale}`);
    await expect(page.getByRole('status').first()).toBeVisible();
    await expect(page.locator('.ui-card')).toHaveCount(0);
    await expect(page).toHaveScreenshot(`home-empty-${locale}.png`, { fullPage: true });
  });

  test(`API failure shows an error state with retry, not a crash (${locale})`, async ({ page }) => {
    await page.goto(`${FAILING_URL}/${locale}`);
    await expect(page.getByRole('alert').first()).toBeVisible();
    await expect(page.getByRole('link', { name: locale === 'ar' ? 'حاول مرة أخرى' : 'Try again' }).first()).toBeVisible();
    await expect(page).toHaveScreenshot(`home-error-${locale}.png`, { fullPage: true });
  });
}

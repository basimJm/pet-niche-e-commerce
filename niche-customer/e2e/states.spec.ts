import { expect, test } from '@playwright/test';
import { EMPTY_URL, FAILING_URL, LOCALES, expectAccessible, text, type Key } from './support';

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

const PRIVATE_EMPTY: [string, string, Key][] = [
  ['cart', '/cart', 'cart.empty'],
  ['orders', '/orders', 'orders.empty'],
  ['wishlist', '/wishlist', 'wishlist.empty'],
  ['notifications', '/notifications', 'notifications.empty'],
  ['reviews', '/reviews', 'reviews.empty'],
  ['addresses', '/account/addresses', 'account.emptyAddresses'],
];

for (const locale of LOCALES) {
  for (const [name, path, key] of PRIVATE_EMPTY) {
    test(`${name} empty state (${locale})`, async ({ page }) => {
      await page.goto(`${EMPTY_URL}/${locale}/login?mock=empty`);
      await page.locator('input[type="tel"]').fill('0791234567');
      await page.locator('form.auth-card button[type="submit"]').click();
      await page.locator('input[autocomplete="one-time-code"]').fill('123456');
      await page.locator('form.auth-card button[type="submit"]').click();
      await page.waitForURL((url) => !url.pathname.includes('login'));
      await expect(page.locator('a[href$="/account"]').first()).toBeAttached();
      await page.goto(`${EMPTY_URL}/${locale}${path}`);
      await expect(page.getByText(text(locale, key)).first()).toBeVisible();
      await expectAccessible(page);
      await expect(page).toHaveScreenshot(`${name}-empty-${locale}.png`, { fullPage: true });
    });
  }

  test(`the catalog and product pages show errors, not crashes (${locale})`, async ({ page }) => {
    for (const path of ['/products', '/categories/dogs', '/search?q=dog']) {
      await page.goto(`${FAILING_URL}/${locale}${path}`);
      await expect(page.getByRole('alert').first()).toBeVisible();
    }
  });
}

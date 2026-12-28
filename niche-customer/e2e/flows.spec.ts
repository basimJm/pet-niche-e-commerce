import { expect, test } from '@playwright/test';
import { settle } from './support';

test('root redirects to the default language', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/ar$/);
});

test('language switch keeps the page working in the other direction', async ({ page }) => {
  await page.goto('/ar');
  await page.getByRole('link', { name: 'English' }).click();
  await expect(page).toHaveURL(/\/en$/);
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
});

test('theme toggle switches and persists across reloads', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/en');
  await page.getByRole('button', { name: /Theme/ }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('product card opens the product page with price and variants', async ({ page }) => {
  await page.goto('/en');
  await page.getByRole('link', { name: 'Chicken dog food' }).first().click();
  await expect(page).toHaveURL(/\/en\/products\/dog-food$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Chicken dog food');
  await expect(page.getByText('Brown · M')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add to cart' })).toBeDisabled();
});

test('unknown product shows the not-found page', async ({ page }) => {
  const response = await page.goto('/en/products/missing-product');
  expect(response?.status()).toBe(404);
});

test('product pages carry hreflang, canonical and structured data', async ({ page }) => {
  await page.goto('/en/products/dog-food');
  await expect(page.locator('link[rel="alternate"][hreflang="ar"]')).toHaveCount(1);
  await expect(page.locator('link[rel="alternate"][hreflang="x-default"]')).toHaveCount(1);
  const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent()) ?? '{}');
  expect(ld).toMatchObject({ '@type': 'Product', offers: { priceCurrency: 'JOD' } });
});

test('robots disallows everything outside production', async ({ request }) => {
  expect(await (await request.get('/robots.txt')).text()).toContain('Disallow: /');
});

test('product card lifts on hover; reduced motion turns it off', async ({ page, browserName }, info) => {
  test.skip(info.project.name === 'mobile', 'hover is a desktop interaction; touch uses :active');
  await page.goto('/en');
  await settle(page);
  const card = page.locator('.ui-card').first();
  await card.hover();
  await expect.poll(() => card.evaluate((el) => getComputedStyle(el).transform)).not.toBe('none');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.mouse.move(0, 0);
  await card.hover();
  await expect.poll(() => card.evaluate((el) => getComputedStyle(el).transform)).toBe('none');
  expect(browserName).toBeTruthy();
});

test('keyboard users reach the main content with the skip link', async ({ page }) => {
  await page.goto('/en');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
});

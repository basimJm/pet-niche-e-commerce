import { expect, test } from '@playwright/test';
import { signIn, text } from '../e2e/support';

const PHONE = process.env.CUSTOMER_PHONE_LOCAL ?? '0799000002';

test('home → product → cart → checkout places and cancels a real order', async ({ page }) => {
  const locale = 'en';
  await signIn(page, locale, `/${locale}`, PHONE);
  await page.waitForResponse((r) => r.url().includes('/customer/cart') && r.ok());
  await expect(page.locator('a[href$="/account"]').first()).toBeAttached();

  await page.goto(`/${locale}`);
  const firstCard = page.locator('.ui-card__title a').first();
  await expect(firstCard).toBeVisible();
  await firstCard.click();
  await expect(page).toHaveURL(/\/en\/products\//);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  await page.getByRole('button', { name: text(locale, 'product.addToCart') }).click();
  await expect(page.locator('.toast', { hasText: text(locale, 'product.added') })).toBeVisible();
  await page.goto(`/${locale}/cart`);
  const increase = page.getByRole('button', { name: text(locale, 'cart.increase') }).first();
  const checkout = page.getByRole('link', { name: text(locale, 'cart.checkout') });
  for (let i = 0; i < 4 && (await checkout.getAttribute('aria-disabled')) === 'true'; i++) {
    if (await increase.isDisabled()) break;
    await increase.click();
    await page.waitForTimeout(400);
  }
  await expect(checkout).not.toHaveAttribute('aria-disabled', 'true');
  await checkout.click();
  await expect(page).toHaveURL(/\/en\/checkout/);
  const place = page.getByRole('button', { name: text(locale, 'checkout.place') });
  await expect(place).toBeEnabled();
  await place.click();
  await expect(page).toHaveURL(/\/en\/orders\/[^/?]+\?placed=1/);
  await expect(page.getByText(text(locale, 'checkout.placed'))).toBeVisible();

  await page.getByRole('button', { name: text(locale, 'orders.cancel') }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: text(locale, 'orders.cancel') }).click();
  await expect(page.getByRole('button', { name: text(locale, 'orders.cancel') })).toHaveCount(0);
});

test('catalog and product pages are server rendered from real data', async ({ request }) => {
  const html = await (await request.get('/en/products')).text();
  expect(html).toContain('ui-card');
  expect((await request.get('/en/products/no-such-product-xyz')).status()).toBe(404);
});

import { expect, test } from '@playwright/test';

test('root redirects to the default locale', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/en$/);
});

test('is never indexable: robots.txt, header and meta', async ({ page, request }) => {
  const robots = await request.get('/robots.txt');
  expect(await robots.text()).toContain('Disallow: /');
  const res = await page.goto('/en');
  expect(res?.headers()['x-robots-tag']).toContain('noindex');
  expect(res?.headers()['cache-control']).toContain('no-store');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
});

test('sidebar navigates and switches language', async ({ page }) => {
  await page.goto('/en');
  await expect(page.getByRole('link', { name: 'Orders' })).toBeVisible();
  await page.getByRole('link', { name: 'العربية' }).click();
  await expect(page).toHaveURL(/\/ar$/);
  await expect(page.getByRole('link', { name: 'الطلبات' })).toBeVisible();
});

test('login form validates required fields and is keyboard reachable', async ({ page }) => {
  await page.goto('/en/login');
  await page.getByLabel('Email').focus();
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Password')).toBeFocused();
  await expect(page.getByLabel('Email')).toHaveJSProperty('validity.valueMissing', true);
});

test('theme toggle persists across reload', async ({ page }) => {
  await page.goto('/en');
  const before = await page.locator('html').getAttribute('data-theme');
  await page.locator('.prefs button').last().click();
  const after = await page.locator('html').getAttribute('data-theme');
  expect(after).not.toBe(before);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', after!);
});

test('unknown locale gives 404', async ({ page }) => {
  const res = await page.goto('/xx');
  expect(res?.status()).toBe(404);
});

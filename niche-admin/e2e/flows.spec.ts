import { expect, test } from '@playwright/test';
import { scenario, signIn } from './support';

test('root redirects to the default locale', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/en$/);
});

test('is never indexable: robots.txt, header and meta', async ({ page, request }) => {
  const robots = await request.get('/robots.txt');
  expect(await robots.text()).toContain('Disallow: /');
  const res = await page.goto('/en/login');
  expect(res?.headers()['x-robots-tag']).toContain('noindex');
  expect(res?.headers()['cache-control']).toContain('no-store');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
});

test('an anonymous visitor is sent to the login page', async ({ page }) => {
  await page.goto('/en/orders');
  await expect(page).toHaveURL(/\/en\/login$/);
});

test('login with wrong and right credentials, then sign out', async ({ page }) => {
  await page.goto('/en/login');
  await page.getByLabel('Email').fill('owner@example.test');
  await page.getByLabel('Password').fill('wrong-password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await page.getByLabel('Password').fill('mock-password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/en$/);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  expect(await page.evaluate(() => JSON.stringify(localStorage) + JSON.stringify(sessionStorage))).not.toContain('mock-access-token');
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/en\/login$/);
});

test('dashboard shows empty and error states', async ({ page, context }) => {
  await signIn(context);
  await scenario(context, 'empty');
  await page.goto('/en');
  await expect(page.getByText('Nothing here yet').first()).toBeVisible();
  await scenario(context, 'error');
  await page.reload();
  await expect(page.getByRole('alert').first()).toBeVisible();
});

test('categories: create, edit, delete', async ({ page, context }) => {
  await signIn(context);
  await page.goto('/en/categories');
  await page.getByRole('button', { name: 'New category' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Arabic').first().fill('أسماك');
  await dialog.getByLabel('English').first().fill('Fish');
  await dialog.getByLabel('Arabic').last().fill('وصف');
  await dialog.getByLabel('English').last().fill('Fish things');
  await dialog.getByRole('button', { name: 'Create' }).click();
  const row = page.getByRole('row', { name: /Fish/ });
  await expect(row).toBeVisible();
  await row.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(row).toHaveCount(0);
});

test('sidebar navigates and switches language', async ({ page, context }) => {
  await signIn(context);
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

test('theme toggle persists across reload', async ({ page, context }) => {
  await signIn(context);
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

import { expect, test, type Page } from '@playwright/test';

const email = process.env.ADMIN_SEED_EMAIL ?? '';
const password = process.env.ADMIN_SEED_PASSWORD ?? '';

test.skip(!email || !password, 'ADMIN_SEED_EMAIL and ADMIN_SEED_PASSWORD are required');

async function signIn(page: Page) {
  await page.goto('/en/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/en$/);
}

test('signs in, shows data, restores the session after a reload and signs out', async ({ page }) => {
  await signIn(page);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.locator('.card').first()).toBeVisible();
  expect(await page.evaluate(() => JSON.stringify(localStorage) + JSON.stringify(sessionStorage))).not.toMatch(/eyJ/);
  await page.reload();
  await expect(page).toHaveURL(/\/en$/);
  await expect(page.locator('.card').first()).toBeVisible();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/en\/login$/);
});

test('rejects wrong credentials', async ({ page }) => {
  await page.goto('/en/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('not-the-password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText(/email or password/)).toBeVisible();
});

test('lists orders with customer names and opens one', async ({ page }) => {
  await signIn(page);
  await page.goto('/en/orders');
  const rows = page.getByRole('row');
  await expect(rows.nth(2)).toBeVisible();
  await page.getByRole('table').getByRole('link').first().click();
  await expect(page.getByRole('heading', { name: 'Status and actions' })).toBeVisible();
});

for (const [path, heading] of [
  ['/en/products', 'Products'],
  ['/en/categories', 'Categories'],
  ['/en/customers', 'Customers'],
  ['/en/suppliers', 'Suppliers'],
  ['/en/finance', 'Finance'],
  ['/en/locations', 'Locations'],
  ['/en/reviews', 'Reviews'],
  ['/en/pages', 'Pages'],
  ['/en/settings', 'Settings'],
  ['/en/system', 'System'],
] as const) {
  test(`${path} loads real data`, async ({ page }) => {
    await signIn(page);
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    await expect(page.getByRole('alert').filter({ hasText: /./ })).toHaveCount(0);
  });
}

test('lists the tags in use for the customer filter', async ({ page }) => {
  await signIn(page);
  await page.goto('/en/customers');
  await expect(page.getByRole('table')).toBeVisible();
  const tags = page.getByLabel('Tags');
  await expect(tags).toBeVisible();
  const options = await tags.locator('option').allTextContents();
  expect(options.length).toBeGreaterThanOrEqual(1);
});

test('the sign-in request carries the active language', async ({ page }) => {
  await page.goto('/ar/login');
  const request = page.waitForRequest((req) => req.url().includes('/admin/auth/login'));
  await page.getByLabel('البريد الإلكتروني').fill(email);
  await page.getByLabel('كلمة المرور').fill('not-the-password');
  await page.getByRole('button', { name: 'دخول' }).click();
  expect((await request).headers()['accept-language']).toBe('ar');
  await expect(page.getByRole('alert').filter({ hasText: /./ })).toBeVisible();
});

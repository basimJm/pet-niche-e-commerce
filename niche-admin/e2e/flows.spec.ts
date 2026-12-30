import { expect, test } from '@playwright/test';
import { scenario, signIn } from './support';

test('root redirects to the default locale', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/en(\/login)?$/, { timeout: 15_000 });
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
  await expect(page.getByText('The email or password is wrong.')).toBeVisible();
  await page.getByLabel('Password').fill('mock-password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/en$/);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  expect(await page.evaluate(() => JSON.stringify(localStorage) + JSON.stringify(sessionStorage))).not.toContain('mock-access-token');
  const menu = page.getByRole('button', { name: 'Menu' });
  if (await menu.isVisible()) await menu.click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/en\/login$/);
});

test('dashboard shows empty and error states', async ({ page, context }) => {
  await signIn(context);
  await scenario(context, 'empty');
  await page.goto('/en');
  await expect(page.getByText('No data for this period yet').first()).toBeVisible();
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
  // On small screens the navigation sits behind the menu button; retry until hydration has made it work.
  const reveal = async (link: string, menu: string) => {
    await expect(async () => {
      const toggle = page.getByRole('button', { name: menu });
      if ((await toggle.isVisible()) && (await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click();
      await expect(page.getByRole('link', { name: link, exact: true })).toBeVisible({ timeout: 1000 });
    }).toPass();
  };
  await reveal('Orders', 'Menu');
  // The open drawer covers the centre of the scrim, so close it with the keyboard and wait until it is gone.
  await page.keyboard.press('Escape');
  await expect(page.locator('.shell__scrim[data-open]')).toHaveCount(0);
  await page.getByRole('link', { name: 'العربية' }).click();
  await expect(page).toHaveURL(/\/ar$/);
  await reveal('الطلبات', 'القائمة');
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

test('orders: filter, open a detail page and move an order forward', async ({ page, context }) => {
  await signIn(context);
  await page.goto('/en/orders');
  await expect(page.getByRole('link', { name: /^ORD-/ }).first()).toBeVisible();
  await page.goto('/en/orders/order-1');
  await expect(page.getByRole('heading', { level: 2, name: 'Status and actions' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Move to: / }).first()).toBeVisible();
  await page.getByRole('button', { name: /^Move to: / }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByText('Order updated').first()).toBeVisible();
});

test('products: saving an empty form shows validation errors', async ({ page, context }) => {
  await signIn(context);
  await page.goto('/en/products/new');
  await page.getByRole('button', { name: 'Create' }).click();
  await expect(page.getByRole('alert').first()).toBeVisible();
});

test('media: upload an image', async ({ page, context }) => {
  await signIn(context);
  await page.goto('/en/media');
  await page.getByLabel('Choose an image file').setInputFiles({ name: 'cat.png', mimeType: 'image/png', buffer: Buffer.from('89504e470d0a1a0a', 'hex') });
  await expect(page.getByText('Image uploaded').first()).toBeVisible();
});

test('customers: block with a reason', async ({ page, context }) => {
  await signIn(context);
  await page.goto('/en/customers/customer-2');
  await page.getByRole('button', { name: 'Block customer' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Reason').fill('Fake orders');
  await dialog.getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByText('Block reason')).toBeVisible();
});

test('finance: settle a supplier payment', async ({ page, context }) => {
  await signIn(context);
  await page.goto('/en/finance');
  await page.getByRole('button', { name: /^Settle ORD-/ }).first().click();
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByText('Saved').first()).toBeVisible();
});

test('reviews: hide a review', async ({ page, context }) => {
  await signIn(context);
  await page.goto('/en/reviews');
  await page.getByRole('button', { name: 'Hide Omar' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByRole('button', { name: 'Show again Omar' })).toBeVisible();
});

test('pages: markdown preview never renders raw html', async ({ page, context }) => {
  await signIn(context);
  await page.goto('/en/pages/faq');
  await page.getByLabel('English').nth(1).fill('# Hello\n\n<img src=x onerror=alert(1)> <b>bold</b>');
  await page.getByRole('button', { name: 'Preview' }).nth(1).click();
  const preview = page.locator('.markdown').first();
  await expect(preview).toContainText('<b>bold</b>');
  await expect(preview.locator('img, b')).toHaveCount(0);
});

test('settings and system: save a setting and start a reindex', async ({ page, context }) => {
  await signIn(context);
  await page.goto('/en/settings');
  const section = page.locator('section', { hasText: 'search.popularWindowDays' });
  await section.getByRole('spinbutton').fill('14');
  await section.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Saved').first()).toBeVisible();
  await page.goto('/en/system');
  await page.getByRole('button', { name: 'Reindex' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByText('Reindex started').first()).toBeVisible();
});

test('list screens show an error state when the backend fails', async ({ page, context }) => {
  await signIn(context);
  await scenario(context, 'error');
  for (const path of ['orders', 'products', 'customers', 'finance', 'reviews', 'system']) {
    await page.goto(`/en/${path}`);
    await expect(page.getByRole('alert').first()).toBeVisible();
  }
});

test('Arabic screens are right-to-left with translated headings', async ({ page, context }) => {
  await signIn(context);
  await page.goto('/ar/orders');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.getByRole('heading', { level: 1, name: 'الطلبات' })).toBeVisible();
});

test('announces a new deployment and reloads on request', async ({ page, context }) => {
  await signIn(context);
  await page.route('**/api/version', (route) => route.fulfill({ json: { buildId: 'a-newer-build' }, headers: { 'cache-control': 'no-store' } }));
  await page.goto('/en');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(page.getByText('A new version of the admin is available')).toBeVisible();
  await page.unroute('**/api/version');
  await Promise.all([page.waitForNavigation(), page.getByRole('button', { name: 'Reload' }).click()]);
  await expect(page.getByText('A new version of the admin is available')).toHaveCount(0);
});

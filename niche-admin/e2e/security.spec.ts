import { expect, test } from '@playwright/test';
import { signIn } from './support';

const PAGES = ['/en/login', '/ar/login', '/en', '/en/orders', '/en/products', '/en/customers', '/en/finance', '/en/settings', '/en/system'];

test.describe('security', () => {
  for (const path of PAGES) {
    test(`${path} is private, never cached, noindex and sent with security headers`, async ({ page, context }) => {
      await signIn(context);
      const response = await page.goto(path);
      const headers = response?.headers() ?? {};
      expect(headers['cache-control']).toContain('no-store');
      expect(headers['x-robots-tag']).toContain('noindex');
      expect(headers['x-content-type-options']).toBe('nosniff');
      expect(headers['referrer-policy']).toBe('no-referrer');
      expect(headers['x-frame-options']).toBe('DENY');
      expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
      expect(headers['content-security-policy']).toContain("object-src 'none'");
      expect(headers['permissions-policy']).toContain('camera=()');
      expect(headers['x-powered-by']).toBeUndefined();
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    });
  }

  test('hashed assets are immutable but still carry the security headers', async ({ page, request }) => {
    await page.goto('/en/login');
    const src = await page.locator('script[src*="/_next/static/"]').first().getAttribute('src');
    const asset = await request.get(src ?? '');
    expect(asset.headers()['cache-control']).toContain('immutable');
    expect(asset.headers()['x-content-type-options']).toBe('nosniff');
  });

  test('robots.txt disallows everything', async ({ request }) => {
    expect(await (await request.get('/robots.txt')).text()).toContain('Disallow: /');
  });

  test('no token or secret is kept in web storage or readable cookies after signing in', async ({ page, context }) => {
    await page.goto('/en/login');
    await page.getByLabel('Email').fill('owner@example.test');
    await page.getByLabel('Password').fill('mock-password');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/en$/);
    await expect(page.locator('.card').first()).toBeVisible();
    const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
    expect(stored).not.toMatch(/token|eyJ|mock-password|password/i);
    expect(await page.evaluate(() => document.cookie)).not.toMatch(/access|token|eyJ/i);
    expect((await context.cookies()).some((cookie) => /access/i.test(cookie.name))).toBe(false);
  });

  test('the version endpoint reports the build and is never cached', async ({ request }) => {
    const response = await request.get('/api/version');
    expect(response.headers()['cache-control']).toContain('no-store');
    expect((await response.json()).buildId).toEqual(expect.any(String));
  });

  test('an API failure never leaks a stack trace or token into the page', async ({ page, context }) => {
    await signIn(context);
    await context.addCookies([{ name: 'niche-mock-scenario', value: 'error', url: 'http://localhost:3201' }]);
    await page.goto('/en/orders');
    const body = await page.locator('body').innerText();
    expect(body).not.toMatch(/at \w+ \(|node_modules|eyJ/);
  });
});

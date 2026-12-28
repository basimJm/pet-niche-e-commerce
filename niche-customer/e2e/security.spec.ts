import { expect, test } from '@playwright/test';
import { addToCart, signIn } from './support';

const FORBIDDEN_FIELDS = /costPrice|supplier|purchasePrice|"cost"/i;

test.describe('security', () => {
  test('pages carry hardening headers and a CSP without remote script origins', async ({ request }) => {
    const response = await request.get('/en/products');
    const headers = response.headers();
    const csp = headers['content-security-policy'];
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).not.toMatch(/script-src[^;]*https:/);
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['x-frame-options']).toBe('DENY');
    expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(headers['permissions-policy']).toContain('camera=()');
    expect(headers['x-powered-by']).toBeUndefined();
  });

  test('catalog and product HTML never expose cost or supplier fields', async ({ request }) => {
    for (const path of ['/en/products', '/en/products/dog-food', '/ar/categories/dogs']) {
      expect(await (await request.get(path)).text()).not.toMatch(FORBIDDEN_FIELDS);
    }
  });

  test('a signed-in session keeps no token in web storage or script-readable cookies', async ({ page }) => {
    await signIn(page, 'en');
    await addToCart(page, 'en');
    const stored = await page.evaluate(() => JSON.stringify({ local: { ...localStorage }, session: { ...sessionStorage }, cookie: document.cookie }));
    expect(stored).not.toMatch(/token|jwt|refresh|eyJ/i);
  });

  test('the revalidation endpoint stays closed without the secret', async ({ request }) => {
    expect([403, 503]).toContain((await request.post('/api/revalidate')).status());
    expect([403, 503]).toContain((await request.post('/api/revalidate', { headers: { 'x-revalidate-secret': 'wrong' } })).status());
  });
});

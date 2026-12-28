import { expect, test, type Page } from '@playwright/test';
import { LOCALES, THEMES, addToCart, expectAccessible, prefer, settle, signIn, type Locale } from './support';

interface Screen {
  name: string;
  path: string;
  /** Runs after sign-in, before the page is opened. */
  prepare?: (page: Page, locale: Locale) => Promise<void>;
  signedIn?: boolean;
}

const PUBLIC: Screen[] = [
  { name: 'home', path: '' },
  { name: 'catalog', path: '/products' },
  { name: 'catalog-filtered', path: '/products?sort=price&minPrice=5&maxPrice=30' },
  { name: 'category', path: '/categories/dogs' },
  { name: 'product', path: '/products/dog-food' },
  { name: 'search', path: '/search?q=dog' },
  { name: 'page', path: '/pages/about' },
  { name: 'login', path: '/login' },
];

const PRIVATE: Screen[] = [
  { name: 'cart', path: '/cart', prepare: (page, locale) => addToCart(page, locale, 'bed') },
  { name: 'checkout', path: '/checkout', prepare: (page, locale) => addToCart(page, locale, 'bed') },
  { name: 'orders', path: '/orders' },
  { name: 'order', path: '/orders/ORD-000002' },
  { name: 'account', path: '/account' },
  { name: 'addresses', path: '/account/addresses' },
  { name: 'wishlist', path: '/wishlist' },
  { name: 'notifications', path: '/notifications' },
  { name: 'reviews', path: '/reviews' },
];

for (const locale of LOCALES) {
  for (const theme of THEMES) {
    for (const screen of [...PUBLIC, ...PRIVATE.map((s) => ({ ...s, signedIn: true }))] as Screen[]) {
      test(`${screen.name} ${locale} ${theme}: renders, is accessible and matches the snapshot`, async ({ page }) => {
        await prefer(page, theme);
        if (screen.signedIn) {
          await signIn(page, locale);
          await expect(page).not.toHaveURL(/login/);
          await screen.prepare?.(page, locale);
        }
        await page.goto(`/${locale}${screen.path}`);
        await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
        await settle(page);

        await expect(page.locator('html')).toHaveAttribute('lang', locale);
        await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr');
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
        await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);

        await expectAccessible(page);
        await expect(page).toHaveScreenshot(`${screen.name}-${locale}-${theme}.png`, { fullPage: true });
      });
    }
  }
}

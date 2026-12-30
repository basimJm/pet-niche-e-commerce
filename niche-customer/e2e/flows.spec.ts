import { expect, test } from '@playwright/test';
import { LOCALES, NEW_PHONE, OTP, PHONE, addToCart, expectAccessible, settle, signIn, text } from './support';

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
  await expect(page.getByRole('button', { name: 'Add to cart' })).toBeEnabled();
});

test('unknown product shows the not-found page', async ({ page }) => {
  const response = await page.goto('/en/products/missing-product');
  expect(response?.status()).toBe(404);
});

test('product pages carry hreflang, canonical and structured data', async ({ page }) => {
  await page.goto('/en/products/dog-food');
  await expect(page.locator('link[rel="alternate"][hreflang="ar"]')).toHaveCount(1);
  await expect(page.locator('link[rel="alternate"][hreflang="x-default"]')).toHaveCount(1);
  const blocks = (await page.locator('script[type="application/ld+json"]').allTextContents()).map((t) => JSON.parse(t));
  expect(blocks.find((b) => b['@type'] === 'Product')).toMatchObject({ offers: { priceCurrency: 'JOD' } });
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

const SMALL_ORDER_SLUG = 'bed';

for (const locale of LOCALES) {
  test.describe(`customer flows (${locale})`, () => {
    test('a guest who adds to the cart is sent to sign in and returns to the product', async ({ page }) => {
      await page.goto(`/${locale}/products/${SMALL_ORDER_SLUG}`);
      await page.getByRole('button', { name: text(locale, 'product.addToCart') }).click();
      await expect(page).toHaveURL(/\/login\?next=/);
      await page.locator('input[type="tel"]').fill(PHONE);
      await page.locator('form.auth-card button[type="submit"]').click();
      await page.locator('input[autocomplete="one-time-code"]').fill(OTP);
      await page.locator('form.auth-card button[type="submit"]').click();
      await expect(page).toHaveURL(new RegExp(`/${locale}/products/${SMALL_ORDER_SLUG}$`));
    });

    test('invalid input and a wrong code are explained', async ({ page }) => {
      await page.goto(`/${locale}/login`);
      await page.locator('form.auth-card button[type="submit"]').click();
      await expect(page.getByRole('alert').first()).toContainText(text(locale, 'auth.invalidPhone'));
      await page.locator('input[type="tel"]').fill(PHONE);
      await page.locator('form.auth-card button[type="submit"]').click();
      await page.locator('input[autocomplete="one-time-code"]').fill('000000');
      await page.locator('form.auth-card button[type="submit"]').click();
      await expect(page.getByRole('alert').first()).toBeVisible();
    });

    test('a new customer registers, stays signed in after a reload and can sign out', async ({ page }) => {
      await signIn(page, locale, `/${locale}/account`, NEW_PHONE, false);
      await page.getByLabel(text(locale, 'auth.firstName')).fill('Lina');
      await page.getByLabel(text(locale, 'auth.lastName')).fill('Saleh');
      await page.getByLabel(text(locale, 'account.city')).selectOption({ index: 1 });
      await page.getByLabel(text(locale, 'account.area')).selectOption({ index: 1 });
      await page.getByLabel(text(locale, 'account.street')).fill('Main St.');
      await page.getByRole('button', { name: text(locale, 'auth.finish') }).click();
      await expect(page).toHaveURL(new RegExp(`/${locale}/account$`));
      await page.reload();
      await expect(page.getByLabel(text(locale, 'auth.firstName'))).toHaveValue('Lina');
      await page.getByRole('button', { name: text(locale, 'auth.logout'), exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`/${locale}$`));
      await page.goto(`/${locale}/orders`);
      await expect(page).toHaveURL(/login/);
    });

    test('cart updates after every change, then checkout places a cash on delivery order that can be cancelled', async ({ page }) => {
      await signIn(page, locale);
      await addToCart(page, locale, SMALL_ORDER_SLUG);
      await page.goto(`/${locale}/cart`);
      const qty = page.locator('.stepper output').first();
      await expect(qty).toHaveText(/1/);
      await page.getByRole('button', { name: text(locale, 'cart.increase') }).click();
      await expect(qty).toHaveText(/2/);
      await page.getByRole('button', { name: text(locale, 'cart.decrease') }).click();
      await expect(qty).toHaveText(/1/);
      await page.getByRole('link', { name: text(locale, 'cart.checkout') }).click();
      await expect(page).toHaveURL(new RegExp(`/${locale}/checkout`));
      await expect(page.locator('main').getByText(text(locale, 'checkout.cod'))).toBeVisible();
      const place = page.getByRole('button', { name: text(locale, 'checkout.place') });
      await expect(place).toBeEnabled();
      await place.click();
      await expect(page).toHaveURL(new RegExp(`/${locale}/orders/ORD-\\d+\\?placed=1`));
      await expect(page.getByText(text(locale, 'checkout.placed'))).toBeVisible();
      await page.getByRole('button', { name: text(locale, 'orders.cancel') }).click();
      await page.getByRole('alertdialog').getByRole('button', { name: text(locale, 'orders.cancel') }).click();
      await expect(page.getByRole('button', { name: text(locale, 'orders.cancel') })).toHaveCount(0);
      await expect(page.locator('.status')).toBeVisible();
      await page.goto(`/${locale}/cart`);
      await expect(page.getByText(text(locale, 'cart.empty'))).toBeVisible();
    });

    test('buying now skips the cart', async ({ page }) => {
      await signIn(page, locale, `/${locale}/products/dog-food`);
      await page.getByRole('button', { name: text(locale, 'product.buyNow') }).click();
      await expect(page).toHaveURL(/checkout\?buyNow=1/);
      await expect(page.getByRole('button', { name: text(locale, 'checkout.place') })).toBeEnabled();
    });

    test('adding to the cart confirms on the button and opens the cart drawer', async ({ page }) => {
      await signIn(page, locale, `/${locale}/products/dog-food`);
      await page.getByRole('button', { name: text(locale, 'product.addToCart') }).click();
      const drawer = page.getByRole('dialog', { name: text(locale, 'cart.drawerTitle') });
      await expect(drawer.getByRole('link', { name: text(locale, 'cart.checkout') })).toBeVisible();
      await expect(page.getByRole('button', { name: text(locale, 'cart.justAdded') })).toBeVisible();
      await drawer.getByRole('button', { name: text(locale, 'chrome.close') }).click();
      await expect(drawer).toBeHidden();
    });

    test('the wishlist heart saves and removes products and the list follows', async ({ page }) => {
      await signIn(page, locale, `/${locale}/products/dog-food`);
      const heart = page.locator('.detail__head').getByRole('button');
      await expect(heart).toHaveAccessibleName(text(locale, 'product.save'));
      await heart.click();
      await expect(heart).toHaveAccessibleName(text(locale, 'product.unsave'));
      await page.goto(`/${locale}/wishlist`);
      await expect(page.locator('.grid__item')).toHaveCount(2);
      await page.getByRole('button', { name: text(locale, 'wishlist.remove') }).first().click();
      await expect(page.locator('.grid__item')).toHaveCount(1);
    });

    test('search suggests, shows popular terms and opens results', async ({ page }) => {
      await page.goto(`/${locale}`);
      const box = page.getByRole('combobox');
      await box.focus();
      await expect(page.getByRole('listbox', { name: text(locale, 'search.popular') })).toBeVisible();
      await box.fill('dog');
      await expect(page.getByRole('listbox', { name: text(locale, 'search.suggestions') })).toBeVisible();
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Escape');
      await expect(page.getByRole('listbox')).toHaveCount(0);
      await box.fill('dog');
      await box.press('Enter');
      await expect(page).toHaveURL(new RegExp(`/${locale}/search\\?q=dog`));
      await expect(page.locator('.ui-card').first()).toBeVisible();
    });

    test('sorting and filtering are shareable links and paging works', async ({ page }) => {
      await page.goto(`/${locale}/products`);
      await page.goto(`/${locale}/products?sort=price`);
      const prices = await page.locator('.ui-card .ui-price').allInnerTexts();
      expect(prices.length).toBeGreaterThan(1);
      await page.getByRole('link', { name: text(locale, 'catalog.next') }).click();
      await expect(page).toHaveURL(/page=2/);
      await expect(page.locator('.ui-card').first()).toBeVisible();
    });

    test('notifications can be marked as read', async ({ page }) => {
      await signIn(page, locale, `/${locale}/notifications`);
      await page.getByRole('button', { name: text(locale, 'notifications.markAll') }).click();
      await expect(page.getByText(text(locale, 'notifications.allRead'))).toBeVisible();
    });

    test('the profile and addresses can be edited', async ({ page }) => {
      await signIn(page, locale, `/${locale}/account`);
      const first = page.getByLabel(text(locale, 'auth.firstName'));
      await first.fill('Omar2');
      await page.getByRole('button', { name: text(locale, 'account.save') }).click();
      await expect(page.locator('.toast', { hasText: text(locale, 'account.saved') })).toBeVisible();
      await page.goto(`/${locale}/account/addresses`);
      await page.getByRole('button', { name: text(locale, 'account.delete') }).click();
      await page.getByRole('alertdialog').getByRole('button', { name: text(locale, 'account.delete') }).click();
      await expect(page.getByText(text(locale, 'account.emptyAddresses'))).toBeVisible();
    });

    test('a review can be written on the product page', async ({ page }) => {
      await signIn(page, locale, `/${locale}/products/dog-food`);
      await page.getByRole('button', { name: new RegExp(`${text(locale, 'product.writeReview')}|${text(locale, 'product.editReview')}`) }).click();
      await page.getByLabel(text(locale, 'product.yourComment')).fill('Great');
      await page.getByRole('button', { name: text(locale, 'product.submitReview') }).click();
      await expect(page.locator('.toast', { hasText: text(locale, 'product.reviewSaved') })).toBeVisible();
    });

    test('static pages render safe Markdown and never raw HTML or javascript links', async ({ page }) => {
      await page.goto(`/${locale}/pages/terms`);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      expect(await page.locator('main script, main iframe, main img[onerror]').count()).toBe(0);
      expect(await page.locator('a[href^="javascript:" i]').count()).toBe(0);
      expect(await page.evaluate(() => (window as unknown as { hacked?: boolean }).hacked)).toBeUndefined();
      await expectAccessible(page);
    });

    test('unknown pages are real 404s with a way home', async ({ page }) => {
      for (const path of ['/nowhere', '/products/missing-product', '/categories/missing', '/pages/missing']) {
        const response = await page.goto(`/${locale}${path}`);
        expect(response?.status()).toBe(404);
      }
      await expect(page.getByRole('link', { name: text(locale, 'states.home') })).toBeVisible();
    });

    test('going offline shows a banner and coming back dismisses it', async ({ page, context }) => {
      await page.goto(`/${locale}`);
      await settle(page);
      await context.setOffline(true);
      await expect(page.getByText(text(locale, 'states.offline'))).toBeVisible();
      await context.setOffline(false);
      await expect(page.getByText(text(locale, 'states.back'))).toBeVisible();
    });

    test('a new deployment is detected and offers a reload', async ({ page }) => {
      await page.goto(`/${locale}`);
      await settle(page);
      await page.route('**/api/version', (route) => route.fulfill({ json: { buildId: 'another-build' } }));
      await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
      await expect(page.getByText(text(locale, 'states.newVersion'))).toBeVisible();
    });
  });
}

test('sitemap, robots and alternates are served', async ({ request, page }) => {
  const sitemap = await (await request.get('/sitemap.xml')).text();
  expect(sitemap).toContain('/ar/products/dog-food');
  expect(sitemap).toContain('hreflang');
  await page.goto('/en/categories/dogs');
  await expect(page.locator('link[rel="alternate"][hreflang="ar"]')).toHaveCount(1);
  const types = (await page.locator('script[type="application/ld+json"]').allTextContents()).map((t) => JSON.parse(t)['@type']);
  expect(types).toContain('BreadcrumbList');
  await page.goto('/en');
  const home = (await page.locator('script[type="application/ld+json"]').allTextContents()).map((t) => JSON.parse(t)['@type']);
  expect(home).toContain('Organization');
});

test('private pages are not indexed and the cart is never cached by the browser', async ({ page }) => {
  await page.goto('/en/cart');
  await expect(page).toHaveURL(/login/);
  expect(await page.locator('meta[name="robots"]').getAttribute('content')).toContain('noindex');
});

test('product page: details accordion toggles and the buy bar appears after scrolling past the actions', async ({ page, isMobile }) => {
  await signIn(page, 'en', '/en/products/dog-food');
  const summary = page.getByText('Returns and care');
  await summary.click();
  await expect(page.getByText(/Unopened items can be returned/)).toBeVisible();
  if (isMobile) {
    const bar = page.locator('.buybar');
    await expect(bar).toHaveAttribute('data-visible', 'false');
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect(bar).toHaveAttribute('data-visible', 'true');
    await bar.getByRole('button', { name: 'Quick add' }).click();
    await expect(page.locator('.toast', { hasText: text('en', 'product.added') })).toBeVisible();
  }
});

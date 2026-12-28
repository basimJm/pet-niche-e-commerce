import { ApiError } from '@niche/core';
import { describe, expect, it } from 'vitest';
import { createCatalogGateway } from '../src/infrastructure/catalog-gateway';
import { createContentGateway, createSearchResultsGateway } from '../src/infrastructure/content-gateway';
import { BACKEND_URL, OTP, PHONE, newTab, reload, requestCode, signedInTab } from './support';

const suite = describe.skipIf(!BACKEND_URL);
const catalog = createCatalogGateway('en');

const failure = async (call: Promise<unknown>) => (await call.then(() => null, (e: unknown) => e)) as ApiError | null;

suite('public catalog (server gateways)', () => {
  it('serves banners, categories, product lists and product detail', async () => {
    expect((await catalog.categories()).length).toBeGreaterThan(0);
    expect(Array.isArray(await catalog.banners())).toBe(true);
    const list = await catalog.products({ page: 1, limit: 5 });
    expect(list.items.length).toBeGreaterThan(0);
    expect(list.meta.total).toBeGreaterThanOrEqual(list.items.length);
    const card = list.items[0]!;
    const product = await catalog.product(card.slug);
    expect(product?.id).toBe(card.id);
    expect(product?.variants.length).toBeGreaterThan(0);
    expect((await catalog.related(card.slug)).every((p) => p.id !== card.id)).toBe(true);
    const reviews = await catalog.reviews(card.slug, { page: 1, limit: 5 });
    expect(reviews.summary.count).toBeGreaterThanOrEqual(0);
  });

  it('answers an unknown product with null, not an error', async () => {
    expect(await catalog.product('no-such-product-xyz')).toBeNull();
  });

  it('filters by category and sorts by price', async () => {
    const [category] = await catalog.categories();
    const filtered = await catalog.products({ page: 1, limit: 20, categorySlug: category!.slug, sort: 'price' });
    const prices = filtered.items.map((p) => p.salePrice);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
    expect(filtered.items.every((p) => p.categoryId === category!.id)).toBe(true);
  });

  it('lists sitemap slugs with paging', async () => {
    const first = await catalog.sitemapProducts(1, 2);
    expect(first.items.length).toBeLessThanOrEqual(2);
    expect(first.items[0]).toEqual({ slug: expect.any(String), updatedAt: expect.any(String) });
    expect(first.meta.limit).toBe(2);
  });

  it('never exposes cost or supplier data', async () => {
    const [card] = (await catalog.products({ page: 1, limit: 1 })).items;
    const product = await catalog.product(card!.slug);
    const text = JSON.stringify([card, product]).toLowerCase();
    for (const word of ['costprice', 'supplier', 'purchaseprice', 'margin']) expect(text).not.toContain(word);
  });

  it('serves static pages and search with suggestions and popular terms', async () => {
    const content = createContentGateway('en');
    const pages = await content.pages();
    expect(pages.length).toBeGreaterThan(0);
    expect((await content.page(pages[0]!.slug))?.slug).toBe(pages[0]!.slug);
    const [card] = (await catalog.products({ page: 1, limit: 1 })).items;
    const word = card!.name.en.split(' ')[0]!;
    const results = await createSearchResultsGateway('en').search({ q: word, page: 1, limit: 5 });
    expect(results.items.length).toBeGreaterThan(0);
    expect(Array.isArray(results.popularSearches)).toBe(true);
    const tab = newTab();
    expect(Array.isArray(await tab.search.suggestions(word))).toBe(true);
    expect(Array.isArray(await tab.search.popular())).toBe(true);
  });
});

suite('sign in and session', () => {
  it('rejects a wrong code and an unauthenticated private call', async () => {
    const tab = newTab();
    await requestCode(tab, PHONE);
    expect(await failure(tab.auth.verifyOtp(PHONE, '000000'))).toBeInstanceOf(ApiError);
    expect((await failure(tab.cart.get()))?.status).toBe(401);
  });

  it('signs in, restores the session from the refresh cookie after a reload, and signs out', async () => {
    const { customer } = await signedInTab();
    expect(customer.phone).toBe(PHONE);
    const reloaded = reload();
    expect((await reloaded.auth.restore())?.id).toBe(customer.id);
    expect((await reloaded.cart.get()).items).toBeDefined();
    await reloaded.auth.logout();
    expect(await reload().auth.restore()).toBeNull();
  });

  it('treats an unknown phone as a new customer that must register', async () => {
    const tab = newTab();
    const phone = '+962799999999';
    await requestCode(tab, phone);
    expect(await tab.auth.verifyOtp(phone, OTP)).toMatchObject({ isNewUser: true, registrationToken: expect.any(String) });
  });
});

suite('shopping as a signed-in customer', () => {
  it('runs cart, wishlist, review, address and an idempotent order that can be cancelled', async () => {
    const { services } = await signedInTab();
    await services.cart.clear();

    const [city] = await services.addresses.cities();
    const [area] = await services.addresses.areas(city!.id);
    const address = await services.addresses.create({ cityId: city!.id, areaId: area!.id, street: 'Integration St.', label: 'Test' });
    expect((await services.addresses.update(address.id, { street: 'Integration Ave.' })).street).toBe('Integration Ave.');
    expect((await services.addresses.list()).map((a) => a.id)).toContain(address.id);

    const inStock = (await catalog.products({ page: 1, limit: 20, availability: 'in_stock' })).items;
    const product = await services.products.get(inStock[0]!.slug);
    const variant = product.variants.find((v) => v.inStock)!;

    await services.wishlist.add(product.id);
    expect(await services.wishlist.ids()).toContain(product.id);
    await services.wishlist.remove(product.id);
    expect(await services.wishlist.ids()).not.toContain(product.id);

    let cart = await services.cart.add(product.id, variant.id, 1);
    expect(cart.items.find((l) => l.variantId === variant.id)?.quantity).toBe(1);
    for (let quantity = 2; !cart.meetsMinimumOrder && quantity <= 50; quantity++) cart = await services.cart.setQuantity(variant.id, quantity);
    expect(cart.meetsMinimumOrder).toBe(true);

    const expectedTotal = cart.subtotal + area!.deliveryFee;
    expect((await failure(services.orders.place({ addressId: address.id, expectedTotal: expectedTotal + 1 }, crypto.randomUUID())))?.code).toBe('ORDER_TOTAL_CHANGED');
    expect((await services.cart.get()).items.length).toBeGreaterThan(0);

    const key = crypto.randomUUID();
    const order = await services.orders.place({ addressId: address.id, expectedTotal }, key);
    expect(order.status).toBe('RECEIVED');
    expect(order.total).toBe(expectedTotal);
    expect((await services.cart.get()).items).toHaveLength(0);

    expect((await services.orders.place({ addressId: address.id, expectedTotal }, key)).id).toBe(order.id);
    expect((await failure(services.orders.place({ addressId: address.id }, key)))?.code).toBe('IDEMPOTENCY_KEY_REUSED');

    expect((await services.orders.get(order.orderNumber)).id).toBe(order.id);
    expect((await services.orders.list({ page: 1, limit: 50 })).items.map((o) => o.id)).toContain(order.id);
    expect((await services.orders.cancel(order.orderNumber)).status).toBe('CANCELLED');

    await services.addresses.remove(address.id).catch(() => undefined);
  });

  it('saves one review per product and lists it with product name and slug', async () => {
    const { services } = await signedInTab();
    const [card] = (await catalog.products({ page: 1, limit: 1 })).items;
    const saved = await services.reviews.save(card!.slug, { rating: 4, comment: 'Integration review' });
    expect((await services.reviews.forProduct(card!.slug))?.id).toBe(saved.id);
    const mine = await services.reviews.mine(1, 50);
    const found = mine.items.find((r) => r.id === saved.id);
    expect(found?.productSlug).toBe(card!.slug);
    expect(found?.productName?.en).toBe(card!.name.en);
  });

  it('reads notifications and recent searches', async () => {
    const { services } = await signedInTab();
    const list = await services.notifications.list({ page: 1, limit: 5 });
    expect(await services.notifications.unreadCount()).toBe(list.unread);
    expect(Array.isArray(await services.search.recent())).toBe(true);
  });
});

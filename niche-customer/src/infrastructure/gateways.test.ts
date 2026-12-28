import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MOCK_OTP, MOCK_PHONE } from '../mocks/fixtures-shop';
import { resetBackend } from '../testing/render';
import { createBrowserServices } from './browser-services';
import { createCatalogGateway } from './catalog-gateway';
import { createContentGateway, createSearchResultsGateway } from './content-gateway';
import { getBrowserApi } from './http';

afterEach(() => vi.unstubAllEnvs());

describe('server gateways', () => {
  const catalog = createCatalogGateway('en');

  it('reads the sitemap product pages', async () => {
    const page = await createCatalogGateway('en').sitemapProducts(1, 5);
    expect(page.items).toHaveLength(5);
    expect(page.items[0]).toEqual({ slug: expect.any(String), updatedAt: expect.any(String) });
    expect(page.meta.totalPages).toBeGreaterThan(1);
  });

  it('loads category, related and review data', async () => {
    expect((await catalog.category('dogs'))?.slug).toBe('dogs');
    expect(await catalog.category('missing')).toBeNull();
    expect((await catalog.related('dog-food')).length).toBeGreaterThan(0);
    const reviews = await catalog.reviews('dog-food', { page: 1, limit: 3, sort: '-createdAt' });
    expect(reviews.summary.count).toBeGreaterThan(0);
    expect(reviews.items.length).toBeLessThanOrEqual(3);
  });

  it('loads static pages and search results', async () => {
    const content = createContentGateway('en');
    expect((await content.pages()).length).toBeGreaterThan(0);
    expect((await content.page('terms'))?.title.en).toBeTruthy();
    expect(await content.page('missing')).toBeNull();
    const found = await createSearchResultsGateway('en').search({ q: 'dog', page: 1, limit: 5 });
    expect(found.items.length).toBeGreaterThan(0);
    expect(Array.isArray(found.popularSearches)).toBe(true);
    vi.stubEnv('MOCK_SCENARIO', 'error');
    await expect(content.page('terms')).rejects.toMatchObject({ status: 500 });
    await expect(createSearchResultsGateway('en').search({ q: 'dog', page: 1, limit: 5 })).rejects.toBeDefined();
  });
});

describe('browser services against the stateful mock', () => {
  beforeEach(() => resetBackend());

  it('reuses one client per tab and follows the locale', () => {
    expect(getBrowserApi('en')).toBe(getBrowserApi('ar'));
  });

  it('signs in, shops, orders and reviews', async () => {
    const s = createBrowserServices('en');
    expect(await s.auth.restore()).toBeNull();
    expect(await s.auth.requestOtp(MOCK_PHONE)).toMatchObject({ resendAfterSeconds: expect.any(Number) });
    const verified = await s.auth.verifyOtp(MOCK_PHONE, MOCK_OTP);
    expect(verified).toMatchObject({ isNewUser: false });
    expect((await s.auth.updateProfile({ firstName: 'Sam' })).firstName).toBe('Sam');

    const product = await s.products.get('dog-food');
    const variant = product.variants.find((v) => v.inStock);
    const added = await s.cart.add(product.id, variant?.id as string, 2);
    expect(added.items[0]?.quantity).toBe(2);
    expect((await s.cart.setQuantity(variant?.id as string, 3)).items[0]?.quantity).toBe(3);

    await s.wishlist.add(product.id);
    expect(await s.wishlist.ids()).toContain(product.id);
    expect((await s.wishlist.list(1, 10)).items.length).toBeGreaterThan(0);
    await s.wishlist.remove(product.id);

    const [address] = await s.addresses.list();
    const order = await s.orders.place({ addressId: address?.id as string }, 'key-1');
    expect(order.status).toBe('RECEIVED');
    expect((await s.orders.list({ page: 1, limit: 10, group: 'active' })).items.length).toBeGreaterThan(0);
    expect((await s.orders.get(order.orderNumber)).id).toBe(order.id);
    expect((await s.orders.cancel(order.orderNumber)).status).toBe('CANCELLED');
    expect((await s.cart.get()).items).toHaveLength(0);
    await s.cart.add(product.id, variant?.id as string, 1);
    expect((await s.cart.remove(variant?.id as string)).items).toHaveLength(0);
    await s.cart.add(product.id, variant?.id as string, 1);
    await s.cart.clear();

    const created = await s.addresses.create({ cityId: 'mock-city-1', areaId: 'mock-area-1', street: 'Rainbow St' });
    expect((await s.addresses.update(created.id, { street: 'Other' })).street).toBe('Other');
    expect((await s.addresses.makeDefault(created.id)).isDefault).toBe(true);
    await s.addresses.remove(created.id);
    const cities = await s.addresses.cities();
    expect((await s.addresses.areas(cities[0]?.id as string)).length).toBeGreaterThan(0);

    const unread = await s.notifications.list({ page: 1, limit: 10 });
    expect(unread.unread).toBeGreaterThan(0);
    expect(await s.notifications.unreadCount()).toBe(unread.unread);
    await s.notifications.markRead(unread.items[0]?.id as string);
    await s.notifications.markAllRead();
    expect(await s.notifications.unreadCount()).toBe(0);

    expect(await s.reviews.forProduct('missing-product-review')).toBeNull();
    const saved = await s.reviews.save('dog-food', { rating: 5, comment: 'Great' });
    expect((await s.reviews.forProduct('dog-food'))?.id).toBe(saved.id);
    expect((await s.reviews.mine(1, 10)).items.length).toBeGreaterThan(0);

    expect((await s.search.suggestions('do')).length).toBeGreaterThan(0);
    expect(Array.isArray(await s.search.popular())).toBe(true);
    await s.search.record('collar');
    expect((await s.search.recent()).some((r) => r.query === 'collar')).toBe(true);
    const [recent] = await s.search.recent();
    await s.search.removeRecent(recent?.id as string);
    await s.search.clearRecent();
    expect(await s.search.recent()).toEqual([]);

    expect((await s.auth.restore())?.phone).toBe(MOCK_PHONE);
    await s.auth.logout();
    expect(await s.auth.restore()).toBeNull();
    await s.auth.verifyOtp(MOCK_PHONE, MOCK_OTP);
    await s.auth.logoutAll();
  });

  it('registers a new customer and rethrows review errors other than 404', async () => {
    const s = createBrowserServices('en');
    const verified = await s.auth.verifyOtp('+962771111111', MOCK_OTP);
    expect(verified).toMatchObject({ isNewUser: true });
    const token = (verified as { registrationToken: string }).registrationToken;
    const customer = await s.auth.register({ registrationToken: token, firstName: 'Ana', lastName: 'Q', address: { cityId: 'mock-city-1', areaId: 'mock-area-1', street: 'S' } });
    expect(customer.firstName).toBe('Ana');
    await s.auth.logout();
    await expect(s.reviews.forProduct('dog-food')).rejects.toMatchObject({ status: 401 });
  });
});

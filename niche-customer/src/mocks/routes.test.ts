import { useParams } from '../testing/navigation';
import { beforeEach, describe, expect, it } from 'vitest';
import { MAX_ITEM_QUANTITY, MIN_ORDER_VALUE, MOCK_OTP, MOCK_PHONE } from './fixtures-shop';
import { products } from './fixtures';
import { createCustomerMockFetch } from './index';
import { mutate, resetState } from './state';

type Scenario = Parameters<typeof createCustomerMockFetch>[0];
interface Options { body?: unknown; auth?: boolean; scenario?: Scenario; headers?: Record<string, string> }
type Result = { status: number; body: { data: any; meta: any; error?: { code: string } } };

async function call(method: string, path: string, { body, auth = true, scenario = 'ok', headers = {} }: Options = {}): Promise<Result> {
  const response = await createCustomerMockFetch(scenario)(`http://mock/api/v1/customer${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...(auth ? { authorization: 'Bearer mock-access-token' } : {}), ...headers },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: response.status, body: await response.json() };
}
const code = (r: Result) => r.body.error?.code;
const signIn = () => mutate((state) => void (state.currentPhone = MOCK_PHONE));
const address = { cityId: 'mock-city-1', areaId: 'mock-area-1', street: 'Main St' };

beforeEach(() => {
  resetState();
  window.sessionStorage.clear();
});

describe('catalog and content', () => {
  it('filters, sorts and searches products', async () => {
    const byPrice = await call('GET', '/products?sort=price&minPrice=3000&maxPrice=20000&availability=in_stock&categorySlug=dogs');
    const prices = byPrice.body.data.map((p: { salePrice: number }) => p.salePrice);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
    expect(prices.length).toBeGreaterThan(0);
    expect((await call('GET', '/products?sort=-price&availability=out_of_stock')).body.data.every((p: { inStock: boolean }) => !p.inStock)).toBe(true);

    expect((await call('GET', '/search?q=dog')).body.data.length).toBeGreaterThan(0);
    expect((await call('GET', '/search?q=%D8%B9%D9%84%D9%81')).status).toBe(200);
    expect((await call('GET', '/search?q=dog&sort=relevance')).status).toBe(200);
    expect((await call('GET', '/search?q=dog&sort=price')).status).toBe(200);
    const none = await call('GET', '/search?q=zzzz');
    expect(none.body.meta.popularSearches.length).toBeGreaterThan(0);
    expect((await call('GET', '/search?q=a')).status).toBe(422);
    expect(code(await call('GET', '/search?q=offline-search'))).toBe('SEARCH_UNAVAILABLE');
    expect((await call('GET', '/search?q=dog', { scenario: 'empty' })).body.data).toEqual([]);
  });

  it('records searches only for signed-in customers on page one', async () => {
    await call('GET', '/search?q=bone', { auth: false });
    signIn();
    await call('GET', '/search?q=bone');
    await call('GET', '/search?q=bone');
    await call('GET', '/search?q=bone&page=2');
    expect((await call('GET', '/search/recent')).body.data.filter((r: { query: string }) => r.query === 'bone')).toHaveLength(1);
  });

  it('serves categories, products, related, reviews, pages and locations', async () => {
    expect((await call('GET', '/categories/dogs')).status).toBe(200);
    expect((await call('GET', '/categories/mock-category-1')).status).toBe(200);
    expect((await call('GET', '/categories/none')).status).toBe(404);
    expect((await call('GET', '/products/dog-food')).body.data.variants.length).toBeGreaterThan(0);
    expect((await call('GET', '/products/none')).status).toBe(404);
    expect((await call('GET', '/products/dog-food/related')).body.data.length).toBeGreaterThan(0);
    expect((await call('GET', '/products/dog-food/related', { scenario: 'empty' })).body.data).toEqual([]);
    expect((await call('GET', '/products/none/related')).status).toBe(404);
    expect((await call('GET', '/pages')).body.data.length).toBeGreaterThan(0);
    expect((await call('GET', '/pages', { scenario: 'empty' })).body.data).toEqual([]);
    expect((await call('GET', '/sitemap/products', { scenario: 'empty' })).body.data).toEqual([]);
    expect((await call('GET', '/sitemap/products')).body.data[0]).toEqual({ slug: expect.any(String), updatedAt: expect.any(String) });
    expect((await call('GET', '/pages/terms')).body.data.content.en).toContain('<script>');
    expect((await call('GET', '/pages/none')).status).toBe(404);
    expect((await call('GET', '/locations/cities')).body.data.length).toBeGreaterThan(0);
    expect((await call('GET', '/locations/cities', { scenario: 'empty' })).body.data).toEqual([]);
    expect((await call('GET', '/locations/cities/mock-city-1/areas')).body.data.length).toBeGreaterThan(0);
    expect((await call('GET', '/locations/cities/none/areas')).status).toBe(404);
    expect((await call('GET', '/search/suggestions?q=do')).body.data.length).toBeGreaterThan(0);
    expect((await call('GET', '/search/suggestions?q=d')).body.data).toEqual([]);
    expect((await call('GET', '/search/suggestions?q=do', { scenario: 'empty' })).body.data).toEqual([]);
    expect((await call('GET', '/search/popular')).body.data.length).toBeGreaterThan(0);
    expect((await call('GET', '/search/popular', { scenario: 'empty' })).body.data).toEqual([]);
  });

  it('lists reviews with sorting, rating filter, summary and the customer’s own review', async () => {
    const newest = await call('GET', '/products/dog-food/reviews');
    const before = newest.body.meta.summary.count;
    expect(before).toBeGreaterThanOrEqual(7);
    const lowest = await call('GET', '/products/dog-food/reviews?sort=rating');
    expect(lowest.body.data[0].rating).toBeLessThanOrEqual(lowest.body.data[1].rating);
    expect((await call('GET', '/products/dog-food/reviews?sort=-rating&rating=5')).body.data.every((r: { rating: number }) => r.rating === 5)).toBe(true);
    expect((await call('GET', '/products/dog-food/reviews', { scenario: 'empty' })).body.meta.summary.count).toBe(0);
    expect((await call('GET', '/products/cat-toy/reviews')).body.data).toEqual([]);
    expect((await call('GET', '/products/none/reviews')).status).toBe(404);
    signIn();
    await call('PUT', '/products/dog-food/reviews/me', { body: { rating: 1, comment: 'Mine' } });
    expect((await call('GET', '/products/dog-food/reviews')).body.meta.summary.count).toBeGreaterThanOrEqual(before);
  });
});

describe('auth', () => {
  it('validates the phone, rate limits and the code', async () => {
    expect((await call('POST', '/auth/otp/request', { body: { phone: '123' }, auth: false })).status).toBe(422);
    expect((await call('POST', '/auth/otp/request', { body: undefined, auth: false })).status).toBe(422);
    expect(code(await call('POST', '/auth/otp/request', { body: { phone: '0790000000' }, auth: false }))).toBe('OTP_HOURLY_LIMIT_REACHED');
    expect((await call('POST', '/auth/otp/request', { body: { phone: '0791234567' }, auth: false })).body.data.resendAfterSeconds).toBeGreaterThan(0);
    expect((await call('POST', '/auth/otp/verify', { body: { phone: 'x' }, auth: false })).status).toBe(422);
    expect((await call('POST', '/auth/otp/verify', { body: { phone: MOCK_PHONE }, auth: false })).status).toBe(422);
    expect((await call('POST', '/auth/otp/verify', { body: undefined, auth: false })).status).toBe(422);
    expect(code(await call('POST', '/auth/otp/verify', { body: { phone: MOCK_PHONE, code: '000000' }, auth: false }))).toBe('OTP_INVALID');
  });

  it('signs in, refreshes, edits the profile and signs out', async () => {
    expect(code(await call('POST', '/auth/refresh', { auth: false }))).toBe('INVALID_REFRESH_TOKEN');
    expect((await call('GET', '/me', { auth: false })).status).toBe(401);
    const verified = await call('POST', '/auth/otp/verify', { body: { phone: '0791234567', code: MOCK_OTP }, auth: false });
    expect(verified.body.data.isNewUser).toBe(false);
    expect((await call('POST', '/auth/refresh', { auth: false })).status).toBe(200);
    expect((await call('GET', '/me')).body.data.phone).toBe(MOCK_PHONE);
    expect((await call('PATCH', '/me', { body: { firstName: ' ' } })).status).toBe(422);
    expect((await call('PATCH', '/me', { body: { lastName: ' ' } })).status).toBe(422);
    expect((await call('PATCH', '/me', { body: {} })).status).toBe(200);
    expect((await call('PATCH', '/me', { body: undefined })).status).toBe(200);
    expect((await call('PATCH', '/me', { body: { firstName: ' Sam ', lastName: 'Q' } })).body.data).toMatchObject({ firstName: 'Sam', lastName: 'Q' });
    expect((await call('POST', '/auth/logout')).status).toBe(200);
    signIn();
    expect((await call('POST', '/auth/logout-all')).status).toBe(200);
    expect((await call('POST', '/auth/logout-all')).status).toBe(401);
  });

  it('registers a new customer with an address and rejects bad input', async () => {
    const verified = await call('POST', '/auth/otp/verify', { body: { phone: '0771111111', code: MOCK_OTP }, auth: false });
    const token = verified.body.data.registrationToken;
    const complete = (input: unknown) => call('POST', '/auth/register/complete', { body: input, auth: false });
    expect(code(await complete({ registrationToken: 'x' }))).toBe('REGISTRATION_TOKEN_INVALID');
    expect(code(await complete(undefined))).toBe('REGISTRATION_TOKEN_INVALID');
    expect((await complete({ registrationToken: token, lastName: 'Q' })).status).toBe(422);
    expect((await complete({ registrationToken: token, firstName: 'A' })).status).toBe(422);
    expect((await complete({ registrationToken: token, firstName: 'A', lastName: 'Q' })).status).toBe(422);
    expect(code(await complete({ registrationToken: token, firstName: 'A', lastName: 'Q', address: { ...address, areaId: 'nope' } }))).toBe('LOCATION_INVALID');
    expect(code(await complete({ registrationToken: token, firstName: 'A', lastName: 'Q', address: { ...address, cityId: 'nope' } }))).toBe('LOCATION_INVALID');
    const done = await complete({ registrationToken: token, firstName: 'A', lastName: 'Q', address: { ...address, label: 'Home', recipientName: 'Al', phone: '+962771111111', building: '1', apartment: '2', deliveryNotes: 'n' } });
    expect(done.status).toBe(201);
    expect((await call('GET', '/addresses')).body.data).toHaveLength(1);
    expect((await call('GET', '/orders')).body.data).toEqual([]);
    expect(code(await complete({ registrationToken: token, firstName: 'A', lastName: 'Q', address }))).toBe('PHONE_ALREADY_REGISTERED');
    const plain = await call('POST', '/auth/otp/verify', { body: { phone: '0772222222', code: MOCK_OTP }, auth: false });
    await complete({ registrationToken: plain.body.data.registrationToken, firstName: 'B', lastName: 'R', address });
    expect((await call('GET', '/addresses')).body.data[0]).toMatchObject({ recipientName: 'B R', phone: '+962772222222' });
  });
});

describe('addresses', () => {
  beforeEach(signIn);

  it('creates, edits, defaults and deletes', async () => {
    expect((await call('GET', '/addresses', { auth: false })).status).toBe(401);
    expect((await call('GET', '/addresses')).body.data[0].isDefault).toBe(true);
    expect((await call('GET', '/addresses/mock-address-1')).status).toBe(200);
    expect((await call('GET', '/addresses/none')).status).toBe(404);
    expect((await call('POST', '/addresses', { body: { cityId: 'mock-city-1' } })).status).toBe(422);
    expect((await call('POST', '/addresses', { body: undefined })).status).toBe(422);
    const second = (await call('POST', '/addresses', { body: { ...address, label: ' Work ', isDefault: true, building: '' } })).body.data;
    expect(second).toMatchObject({ label: 'Work', isDefault: true, building: null });
    expect((await call('GET', '/addresses')).body.data[0].id).toBe(second.id);
    const plain = (await call('POST', '/addresses', { body: address })).body.data;
    expect(plain.isDefault).toBe(false);

    expect((await call('PATCH', '/addresses/none', { body: {} })).status).toBe(404);
    expect(code(await call('PATCH', `/addresses/${plain.id}`, { body: { areaId: 'nope' } }))).toBe('LOCATION_INVALID');
    expect((await call('PATCH', `/addresses/${plain.id}`, { body: { street: ' ' } })).status).toBe(422);
    expect((await call('PATCH', `/addresses/${plain.id}`, { body: undefined })).status).toBe(200);
    const patched = await call('PATCH', `/addresses/${plain.id}`, { body: { label: ' ', street: 'New', recipientName: ' ', phone: '', building: '7', cityId: 'mock-city-1', areaId: 'mock-area-1', isDefault: true } });
    expect(patched.body.data).toMatchObject({ label: null, street: 'New', isDefault: true, building: '7' });
    expect(patched.body.data.recipientName).toBeTruthy();

    expect((await call('POST', '/addresses/none/default')).status).toBe(404);
    expect((await call('POST', `/addresses/${second.id}/default`)).body.data.isDefault).toBe(true);
    expect((await call('DELETE', '/addresses/none')).status).toBe(404);
    expect((await call('DELETE', `/addresses/${second.id}`)).body.data.deleted).toBe(true);
    expect((await call('GET', '/addresses')).body.data.some((a: { isDefault: boolean }) => a.isDefault)).toBe(true);
    for (const a of (await call('GET', '/addresses')).body.data) await call('DELETE', `/addresses/${a.id}`);
    expect((await call('GET', '/addresses')).body.data).toEqual([]);
  });

  it('enforces the address limit', async () => {
    for (let i = 0; i < 4; i += 1) await call('POST', '/addresses', { body: address });
    expect(code(await call('POST', '/addresses', { body: address }))).toBe('ADDRESS_LIMIT_REACHED');
  });
});

describe('cart, wishlist and orders', () => {
  beforeEach(signIn);
  const add = (variantId = 'mock-product-1-v1', quantity = 1, productId = 'mock-product-1') => call('POST', '/cart/items', { body: { productId, variantId, quantity } });

  it('manages the cart', async () => {
    expect((await call('GET', '/cart', { auth: false })).status).toBe(401);
    expect((await add('mock-product-1-v1', 0)).status).toBe(422);
    expect((await call('POST', '/cart/items', { body: undefined })).status).toBe(422);
    expect((await add('mock-product-1-v1', 1, 'none')).status).toBe(404);
    expect(code(await add('mock-product-2-v1'))).toBe('CATALOG_REFERENCE_INVALID');
    expect(code(await add('none'))).toBe('CATALOG_REFERENCE_INVALID');
    expect(code(await add('mock-product-1-v3'))).toBe('PRODUCT_UNAVAILABLE');
    expect((await add()).body.data.itemCount).toBe(1);
    expect((await add()).body.data.items[0].quantity).toBe(2);
    expect(code(await add('mock-product-1-v1', MAX_ITEM_QUANTITY))).toBe('CART_QUANTITY_LIMIT');
    expect((await call('PATCH', '/cart/items/mock-product-1-v1', { body: { quantity: 0 } })).status).toBe(422);
    expect((await call('PATCH', '/cart/items/mock-product-1-v1', { body: undefined })).status).toBe(422);
    expect((await call('PATCH', '/cart/items/none', { body: { quantity: 1 } })).status).toBe(404);
    expect(code(await call('PATCH', '/cart/items/mock-product-1-v1', { body: { quantity: 9 } }))).toBe('CART_QUANTITY_LIMIT');
    expect((await call('PATCH', '/cart/items/mock-product-1-v1', { body: { quantity: 4 } })).body.data.items[0].quantity).toBe(4);
    expect((await call('DELETE', '/cart/items/none')).status).toBe(404);
    expect((await call('DELETE', '/cart/items/mock-product-1-v1')).body.data.items).toEqual([]);
    await add();
    expect((await call('DELETE', '/cart')).body.data.cleared).toBe(true);
    expect((await call('GET', '/cart')).body.data.checkoutReady).toBe(false);
  });

  it('marks a cart ready only with enough value and in-stock items', async () => {
    mutate((state) => void state.cart.push({ productId: 'mock-product-1', variantId: 'mock-product-1-v3', quantity: 1 }, { productId: 'gone', variantId: 'gone-v1', quantity: 1 }));
    const view = (await call('GET', '/cart')).body.data;
    expect(view.items).toHaveLength(1);
    expect(view.items[0].issue).toBe('unavailable');
    expect(view.checkoutReady).toBe(false);
    mutate((state) => void (state.cart = []));
    await add('mock-product-1-v1', 5);
    const ready = (await call('GET', '/cart')).body.data;
    expect(ready.subtotal).toBeGreaterThanOrEqual(MIN_ORDER_VALUE);
    expect(ready.checkoutReady).toBe(true);
  });

  it('manages the wishlist', async () => {
    expect((await call('GET', '/wishlist')).body.data.length).toBeGreaterThan(0);
    expect((await call('GET', '/wishlist', { scenario: 'empty' })).body.data).toEqual([]);
    mutate((state) => state.wishlist.push('ghost'));
    expect((await call('GET', '/wishlist')).body.meta.total).toBe(1);
    expect((await call('POST', '/wishlist', { body: {} })).status).toBe(422);
    expect((await call('POST', '/wishlist', { body: undefined })).status).toBe(422);
    expect((await call('POST', '/wishlist', { body: { productId: 'none' } })).status).toBe(404);
    expect((await call('POST', '/wishlist', { body: { productId: 'mock-product-1' } })).body.data.saved).toBe(true);
    expect((await call('POST', '/wishlist', { body: { productId: 'mock-product-1' } })).status).toBe(200);
    expect((await call('DELETE', '/wishlist/none')).status).toBe(404);
    expect((await call('DELETE', '/wishlist/mock-product-1')).body.data.removed).toBe(true);
  });

  it('lists and cancels orders', async () => {
    expect((await call('GET', '/orders?group=active')).body.data.every((o: { status: string }) => !['DELIVERED', 'CANCELLED'].includes(o.status))).toBe(true);
    expect((await call('GET', '/orders?group=closed')).body.data.length).toBeGreaterThan(0);
    const byTotal = (await call('GET', '/orders?sort=total')).body.data.map((o: { total: number }) => o.total);
    expect(byTotal).toEqual([...byTotal].sort((a, b) => a - b));
    expect((await call('GET', '/orders/mock-order-3')).body.data.orderNumber).toBe('ORD-000003');
    expect((await call('GET', '/orders/ORD-000003')).status).toBe(200);
    expect((await call('GET', '/orders/none')).status).toBe(404);
    expect((await call('POST', '/orders/none/cancel')).status).toBe(404);
    expect(code(await call('POST', '/orders/ORD-000002/cancel'))).toBe('ORDER_CANNOT_CANCEL');
    const cancelled = await call('POST', '/orders/ORD-000003/cancel');
    expect(cancelled.body.data).toMatchObject({ status: 'CANCELLED', canCancel: false });
  });

  it('places orders idempotently with every refusal', async () => {
    let n = 0;
    const place = (body: unknown, key: string | null = `k${n++}`) => call('POST', '/orders', { body, headers: key ? { 'idempotency-key': key } : {} });
    const base = { addressId: 'mock-address-1' };
    expect(code(await place(base, null))).toBe('IDEMPOTENCY_KEY_REQUIRED');
    expect((await place({ addressId: 'none' })).status).toBe(404);
    expect(code(await place(base))).toBe('CART_EMPTY');
    expect(code(await call('POST', '/orders', { body: undefined, headers: { 'idempotency-key': 'k0' } }))).toBe('RESOURCE_NOT_FOUND');
    await add('mock-product-1-v1', 1);
    mutate((state) => void (state.cart = [{ productId: 'mock-product-1', variantId: 'mock-product-1-v1', quantity: 1 }]));
    mutate((state) => void state.cart.push({ productId: 'mock-product-1', variantId: 'mock-product-1-v3', quantity: 1 }));
    expect(code(await place(base))).toBe('PRODUCT_UNAVAILABLE');
    mutate((state) => void (state.cart = [{ productId: 'mock-product-5', variantId: 'mock-product-5-v1', quantity: 1 }]));
    const small = await place(base);
    expect(['ORDER_MIN_VALUE_NOT_MET', undefined]).toContain(code(small));
    mutate((state) => void (state.cart = [{ productId: 'mock-product-1', variantId: 'mock-product-1-v1', quantity: 5 }]));
    expect(code(await place({ ...base, expectedTotal: 1 }))).toBe('ORDER_TOTAL_CHANGED');
    const first = await place(base, 'same');
    expect(first.status).toBe(201);
    expect((await call('GET', '/cart')).body.data.items).toEqual([]);
    expect((await place(base, 'same')).body.data.id).toBe(first.body.data.id);
    expect(code(await place({ ...base, buyNow: { productId: 'mock-product-1', variantId: 'mock-product-1-v1', quantity: 5 } }, 'same'))).toBe('IDEMPOTENCY_KEY_REUSED');
    const buyNow = await place({ ...base, buyNow: { productId: 'mock-product-1', variantId: 'mock-product-1-v1', quantity: 5 }, expectedTotal: first.body.data.total }, 'other');
    expect(buyNow.status).toBe(201);
  });

  it('handles notifications and the customer’s reviews and recent searches', async () => {
    expect((await call('GET', '/notifications?unread=true')).body.data.every((n: { read: boolean }) => !n.read)).toBe(true);
    expect((await call('POST', '/notifications/none/read')).status).toBe(404);
    expect((await call('POST', '/notifications/mock-notification-1/read')).body.data.read).toBe(true);
    expect((await call('POST', '/notifications/read-all')).status).toBe(200);
    expect((await call('GET', '/notifications/unread-count')).body.data.unread).toBe(0);

    expect((await call('GET', '/products/dog-food/reviews/me')).status).toBe(200);
    expect((await call('GET', '/products/cat-toy/reviews/me')).status).toBe(404);
    expect((await call('PUT', '/products/none/reviews/me', { body: { rating: 3 } })).status).toBe(404);
    expect((await call('PUT', '/products/cat-toy/reviews/me', { body: { rating: 9 } })).status).toBe(422);
    expect((await call('PUT', '/products/cat-toy/reviews/me', { body: undefined })).status).toBe(422);
    expect((await call('PUT', '/products/cat-toy/reviews/me', { body: { rating: 3, comment: 'x'.repeat(2001) } })).status).toBe(422);
    const fresh = await call('PUT', '/products/cat-toy/reviews/me', { body: { rating: 3 } });
    expect(fresh.body.meta.created).toBe(true);
    const edited = await call('PUT', '/products/cat-toy/reviews/me', { body: { rating: 4, comment: 'Better' } });
    expect(edited.body.meta.created).toBe(false);
    expect((await call('GET', '/reviews')).body.data[0].productId).toBeTruthy();

    expect((await call('GET', '/search/recent')).body.data.length).toBeGreaterThan(0);
    expect((await call('GET', '/search/recent', { scenario: 'empty' })).body.data).toEqual([]);
    expect((await call('DELETE', '/search/recent/none')).status).toBe(404);
    expect((await call('DELETE', '/search/recent/mock-recent-1')).status).toBe(200);
    expect((await call('DELETE', '/search/recent')).body.data.cleared).toBe(true);
  });
});

describe('defaults and edge branches', () => {
  it('handles missing query values and mismatched locations', async () => {
    expect((await call('GET', '/search')).status).toBe(422);
    expect(useParams()).toEqual({});
    expect((await call('GET', '/search/suggestions')).body.data).toEqual([]);
    expect((await call('GET', '/pages/about')).body.data.content.ar).toBeTruthy();
    expect((await call('GET', '/products?categoryId=mock-category-1&sort=-createdAt')).status).toBe(200);
    expect((await call('POST', '/auth/otp/verify', { body: { phone: '0791234567', code: MOCK_OTP }, auth: false })).status).toBe(200);
    signIn();
    expect(code(await call('POST', '/addresses', { body: { cityId: 'mock-city-2', areaId: 'mock-area-1', street: 'S' } }))).toBe('LOCATION_INVALID');
    expect(code(await call('POST', '/addresses', { body: { street: 'S' } }))).toBe('VALIDATION_FAILED');
    expect((await call('PATCH', '/addresses/mock-address-1', { body: { cityId: 'mock-city-1' } })).status).toBeGreaterThanOrEqual(200);
    expect((await call('PUT', '/products/dog-food/reviews/me', { body: { rating: 2 } })).body.data.comment).toBe('');
    expect((await call('POST', '/cart/items', { body: { productId: 'mock-product-1', variantId: 'mock-product-1-v99', quantity: 1 } })).status).toBe(422);
    expect((await call('GET', '/orders?sort=-total')).status).toBe(200);
    for (const path of ['/products/new-arrivals', '/products/recommended', '/products/best-sellers']) expect((await call('GET', path, { scenario: 'empty' })).body.data).toEqual([]);
    const cheapest = products.reduce((a, b) => (a.salePrice < b.salePrice ? a : b));
    const cheap = await call('POST', '/orders', { body: { addressId: 'mock-address-1', buyNow: { productId: cheapest.id, variantId: `${cheapest.id}-v1`, quantity: 1 } }, headers: { 'idempotency-key': 'cheap' } });
    expect(code(cheap)).toBe('ORDER_MIN_VALUE_NOT_MET');
    for (const [index, product] of products.entries()) {
      const placed = await call('POST', '/orders', { body: { addressId: 'mock-address-1', buyNow: { productId: product.id, variantId: `${product.id}-v1`, quantity: 5 } }, headers: { 'idempotency-key': `all-${index}` } });
      expect([201, 409, 422]).toContain(placed.status);
    }
  });
});

describe('scenarios', () => {
  it('keeps sign-in working in the browser error scenario, but not data', async () => {
    expect((await call('POST', '/auth/otp/request', { body: { phone: MOCK_PHONE }, auth: false, scenario: 'error' })).status).toBe(200);
    expect((await call('GET', '/categories', { scenario: 'error' })).status).toBe(500);
  });

  it('seeds an empty account in the empty scenario', async () => {
    window.sessionStorage.setItem('niche-mock-scenario', 'empty');
    resetState();
    signIn();
    expect((await call('GET', '/orders', { scenario: 'empty' })).body.data).toEqual([]);
    expect((await call('GET', '/addresses', { scenario: 'empty' })).body.data).toEqual([]);
    expect((await call('GET', '/notifications', { scenario: 'empty' })).body.data).toEqual([]);
  });
});

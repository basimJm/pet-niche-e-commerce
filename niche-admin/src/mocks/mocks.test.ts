// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest';
import { ACCESS_TOKEN, createMockAdminFetch, MOCK_PASSWORD } from './index';
import type { MockScenario } from '@niche/api-client/mocks';
import { stubCookieJar } from '../testing/cookie-jar';

interface Reply { status: number; body: any }

function api(scenario: MockScenario = 'ok') {
  const fetchImpl = createMockAdminFetch(scenario);
  const call = async (method: string, path: string, body?: unknown, token: string | null = ACCESS_TOKEN): Promise<Reply> => {
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    const init: RequestInit = { method, headers };
    if (body instanceof FormData) init.body = body;
    else if (body !== undefined) {
      init.body = JSON.stringify(body);
      headers['content-type'] = 'application/json';
    }
    const response = await fetchImpl(`http://mock.local/api/v1${path}`, init);
    return { status: response.status, body: await response.json() };
  };
  return { call, get: (path: string) => call('GET', path), post: (path: string, body?: unknown) => call('POST', path, body), patch: (path: string, body?: unknown) => call('PATCH', path, body), del: (path: string) => call('DELETE', path) };
}

const upload = (type = 'image/png', size = 4) => {
  const form = new FormData();
  form.set('file', new File([new Uint8Array(size)], 'a.png', { type }));
  return form;
};

beforeEach(stubCookieJar);

describe('auth', () => {
  it('logs in, restores the session from the cookie and logs out', async () => {
    const { call, post } = api();
    expect((await post('/admin/auth/login', {})).status).toBe(422);
    expect((await post('/admin/auth/login', { email: 'x@y.z', password: 'bad' })).body.error.code).toBe('INVALID_CREDENTIALS');
    expect((await post('/admin/auth/refresh')).body.error.code).toBe('INVALID_REFRESH_TOKEN');
    const login = await post('/admin/auth/login', { email: 'owner@example.test', password: MOCK_PASSWORD });
    expect(login.body.data).toMatchObject({ accessToken: ACCESS_TOKEN, admin: { role: 'owner' } });
    expect((await post('/admin/auth/refresh')).body.data.accessToken).toBe(ACCESS_TOKEN);
    expect((await call('GET', '/admin/auth/me')).body.data.email).toBe('owner@example.test');
    expect((await post('/admin/auth/logout')).body.data).toEqual({ loggedOut: true });
    expect((await post('/admin/auth/refresh')).status).toBe(401);
  });

  it('rejects data calls without the token', async () => {
    const { call } = api();
    expect((await call('GET', '/admin/orders', undefined, null)).body.error.code).toBe('UNAUTHENTICATED');
  });
});

describe('scenarios', () => {
  it('returns empty lists in the empty scenario, errors in the error scenario, and keeps auth working', async () => {
    const empty = api('empty');
    for (const path of ['/admin/orders', '/admin/products', '/admin/customers', '/admin/suppliers', '/admin/media', '/admin/reviews', '/admin/banners']) {
      expect((await empty.get(path)).body.meta.total).toBe(0);
    }
    expect((await empty.get('/admin/pages')).body.data).toHaveLength(7);
    expect((await empty.get('/admin/dashboard/cards')).body.data.orders.total).toBe(0);
    const failing = api('error');
    expect((await failing.get('/admin/orders')).status).toBe(500);
    expect((await failing.post('/admin/auth/login', { email: 'owner@example.test', password: MOCK_PASSWORD })).status).toBe(200);
  });

  it('delays every data call in the slow scenario', async () => {
    const started = Date.now();
    expect((await api('slow').get('/admin/settings')).status).toBe(200);
    expect(Date.now() - started).toBeGreaterThanOrEqual(1400);
  });
});

describe('orders', () => {
  it('lists, filters, sorts and reads orders', async () => {
    const { get } = api();
    expect((await get('/admin/orders')).body.meta.total).toBe(18);
    expect((await get('/admin/orders?status=NEW&status=CONFIRMED')).body.meta.total).toBe(3);
    expect((await get('/admin/orders?search=ord-2603&customerId=customer-3&supplierId=supplier-1&returnKind=AFTER_DELIVERY')).body.meta.total).toBe(0);
    expect((await get('/admin/orders?returnKind=AFTER_DELIVERY')).body.meta.total).toBe(2);
    expect((await get('/admin/orders?sort=total&limit=3')).body.data).toHaveLength(3);
    expect((await get('/admin/orders?sort=-orderNumber')).body.data[0].orderNumber).toBe('ORD-2618');
    expect((await get('/admin/orders/ORD-2601')).body.data.items).toHaveLength(2);
    expect((await get('/admin/orders/nope')).status).toBe(404);
  });

  it('walks the state machine with its requirements', async () => {
    const { get, post, patch } = api();
    const move = (id: string, body: object) => post(`/admin/orders/${id}/transition`, body);
    expect((await move('order-1', {})).status).toBe(422);
    expect((await move('nope', { to: 'CONFIRMED' })).status).toBe(404);
    expect((await move('order-1', { to: 'DELIVERED' })).body.error.code).toBe('ORDER_INVALID_TRANSITION');
    expect((await move('order-1', { to: 'CONFIRMED' })).body.data.status).toBe('CONFIRMED');
    expect((await move('order-1', { to: 'SUPPLIER_ASSIGNED' })).body.data.suppliers.every((s: any) => s.status === 'ASSIGNED')).toBe(true);
    expect((await patch('/admin/orders/order-1/suppliers/nope', { status: 'ACCEPTED' })).status).toBe(404);
    expect((await patch('/admin/orders/nope/suppliers/supplier-1', { status: 'ACCEPTED' })).status).toBe(404);
    expect((await patch('/admin/orders/order-1/suppliers/supplier-1', { status: 'READY' })).status).toBe(409);
    const accepted = await patch('/admin/orders/order-1/suppliers/supplier-1', { status: 'ACCEPTED' });
    expect(accepted.status).toBe(200);
    const order = (await get('/admin/orders/order-1')).body.data;
    for (const supplier of order.suppliers) await patch(`/admin/orders/order-1/suppliers/${supplier.supplierId}`, { status: 'ACCEPTED' });
    for (const supplier of order.suppliers) await patch(`/admin/orders/order-1/suppliers/${supplier.supplierId}`, { status: 'PREPARING' });
    expect((await get('/admin/orders/order-1')).body.data).toMatchObject({ status: 'PREPARING', preparationStarted: true });
    for (const supplier of order.suppliers) await patch(`/admin/orders/order-1/suppliers/${supplier.supplierId}`, { status: 'READY' });
    expect((await get('/admin/orders/order-1')).body.data.status).toBe('READY_FOR_PICKUP');
    expect((await move('order-1', { to: 'DELIVERY_ASSIGNED' })).body.error.code).toBe('ORDER_REQUIREMENT_MISSING');
    expect((await move('order-1', { to: 'DELIVERY_ASSIGNED', companyId: 'company-1', cost: 1500 })).body.data.deliveryAttempts).toHaveLength(1);
    expect((await patch('/admin/orders/order-1/shipment', { trackingNumber: 'T-1', cost: 1200 })).body.data.deliveryCostTotal).toBe(1200);
    expect((await move('order-1', { to: 'SHIPPED' })).body.data.status).toBe('SHIPPED');
    expect((await move('order-1', { to: 'ON_DELIVERY' })).body.error.details).toHaveLength(2);
    expect((await move('order-1', { to: 'ON_DELIVERY', personName: 'Sam', personPhone: '+962790000000' })).status).toBe(201);
    expect((await move('order-1', { to: 'DELIVERY_FAILED', cost: 900 })).body.data.deliveryAttempts[0].outcome).toBe('FAILED');
    expect((await move('order-1', { to: 'DELIVERY_ASSIGNED', companyId: 'company-2' })).body.data.deliveryAttempts).toHaveLength(2);
    await move('order-1', { to: 'SHIPPED' });
    await move('order-1', { to: 'ON_DELIVERY', personName: 'Sam', personPhone: '1' });
    expect((await move('order-1', { to: 'DELIVERED' })).body.data.deliveredAt).not.toBeNull();
    expect((await move('order-1', { to: 'RETURNED' })).body.data.returnKind).toBe('AFTER_DELIVERY');
    expect((await move('order-1', { to: 'REFUNDED' })).body.data.status).toBe('REFUNDED');
    expect((await move('order-1', { to: 'RETURNED' })).body.data.refundedReturnUsed).toBe(true);
    expect((await move('order-2', { to: 'CANCELLED' })).body.data.items.every((i: any) => !i.stockHeld)).toBe(true);
    expect((await move('order-14', { to: 'RETURNED' })).body.data.returnKind).toBe('DELIVERY_FAILED');
    expect((await get('/admin/finance/report?from=2020-01-01&to=2030-01-01')).body.data.returns.deliveryFailed.orders).toBe(1);
    expect((await move('order-9', { to: 'ON_DELIVERY', personName: 'A', personPhone: '1' })).status).toBe(201);
    expect((await move('order-9', { to: 'DELIVERY_FAILED' })).body.data.deliveryAttempts[0].outcome).toBe('FAILED');
    expect((await patch('/admin/orders/order-4/suppliers/supplier-1', { status: 'DECLINED' })).status).toBe(200);
    expect((await patch('/admin/orders/order-4/suppliers/supplier-1', { status: 'DECLINED' })).status).toBe(409);
  });

  it('records refunds, notes, corrections and supplier switches', async () => {
    const { post, patch } = api();
    expect((await post('/admin/orders/order-11/refunds', {})).status).toBe(422);
    expect((await post('/admin/orders/nope/refunds', { amount: 1 })).status).toBe(404);
    expect((await post('/admin/orders/order-3/refunds', { amount: 1 })).status).toBe(409);
    expect((await post('/admin/orders/order-11/refunds', { amount: 10_000_000 })).body.error.code).toBe('REFUND_EXCEEDS_PAID');
    const refunded = await post('/admin/orders/order-11/refunds', { amount: 1000, supplierRefund: 100, supplierId: 'supplier-1', note: 'late' });
    expect(refunded.body.data.refundedAmount).toBe(1000);
    expect((await post('/admin/orders/order-13/refunds', { amount: 500 })).body.data.refunds[0].note).toBeNull();
    expect((await patch('/admin/orders/order-11/notes', { notes: 'call' })).body.data.notes).toBe('call');
    expect((await patch('/admin/orders/order-11/notes', {})).body.data.notes).toBe('');
    expect((await patch('/admin/orders/order-11/shipment', {})).status).toBe(200);
    expect((await patch('/admin/orders/order-3/shipment', {})).status).toBe(409);
    expect((await post('/admin/orders/order-11/correct-status', {})).status).toBe(422);
    expect((await post('/admin/orders/order-11/correct-status', { reason: 'oops' })).status).toBe(201);
    expect((await post('/admin/orders/order-11/correct-status', { reason: 'oops' })).status).toBe(409);
    expect((await post('/admin/orders/order-17/correct-status', { reason: 'x' })).status).toBe(409);
    expect((await post('/admin/orders/order-1/correct-status', { reason: 'x' })).status).toBe(409);
    await post('/admin/orders/order-2/transition', { to: 'CONFIRMED' });
    expect((await post('/admin/orders/order-2/correct-status', { reason: 'x' })).body.data.status).toBe('NEW');
    await post('/admin/orders/order-12/transition', { to: 'RETURNED' });
    expect((await post('/admin/orders/order-12/correct-status', { reason: 'x' })).body.data.status).toBe('DELIVERED');
    expect((await post('/admin/orders/order-12/correct-status', { reason: 'x' })).status).toBe(409);

    const item = { itemId: 'item-3-0', productId: 'product-2', variantId: 'variant-2-1' };
    expect((await post('/admin/orders/order-3/switch-supplier', {})).status).toBe(422);
    expect((await post('/admin/orders/order-1/switch-supplier', { items: [item] })).status).toBe(409);
    expect((await post('/admin/orders/order-4/switch-supplier', { items: [{ ...item, productId: 'nope' }] })).body.error.code).toBe('CATALOG_REFERENCE_INVALID');
    expect((await post('/admin/orders/order-5/switch-supplier', { items: [{ itemId: 'item-4-0', productId: 'product-3', variantId: 'variant-3-1' }] })).status).toBe(201);
    const switched = await post('/admin/orders/order-4/switch-supplier', { items: [{ itemId: 'item-3-0', productId: 'product-2', variantId: 'variant-2-1', supplierCost: 100 }, { itemId: 'item-3-1', productId: 'product-1', variantId: 'variant-1-1' }], reason: 'out' });
    expect(switched.body.data).toMatchObject({ status: 'SUPPLIER_ASSIGNED' });
    expect(switched.body.data.items[0].switches).toHaveLength(1);
  });
});

describe('catalog', () => {
  it('manages categories', async () => {
    const { get, post, patch, del } = api();
    expect((await get('/admin/categories?search=dogs&isActive=true')).body.meta.total).toBe(1);
    expect((await get('/admin/categories?isActive=false')).body.meta.total).toBe(0);
    expect((await get('/admin/categories/category-1')).body.data.id).toBe('category-1');
    expect((await post('/admin/categories', {})).status).toBe(422);
    const created = await post('/admin/categories', { name: { ar: 'أسماك', en: 'Fish tanks' }, description: { ar: 'و', en: 'd' }, imageId: 'media-1' });
    expect(created.body.data).toMatchObject({ slug: 'fish-tanks', isActive: true });
    const plain = await post('/admin/categories', { name: { ar: 'س', en: 'Plain' }, description: { ar: 'و', en: 'd' }, slug: 'plain', sortOrder: 9, isActive: false });
    expect(plain.body.data.image).toBeNull();
    expect((await patch(`/admin/categories/${plain.body.data.id}`, { sortOrder: 2 })).status).toBe(200);
    expect((await patch(`/admin/categories/${created.body.data.id}`, { slug: 'dogs' })).body.error.code).toBe('SLUG_ALREADY_EXISTS');
    expect((await patch(`/admin/categories/${created.body.data.id}`, { imageId: 'media-2', isActive: false })).body.data.isActive).toBe(false);
    expect((await patch('/admin/categories/category-1', { name: { ar: 'ك', en: 'Dogs!' } })).status).toBe(200);
    expect((await patch('/admin/categories/nope', {})).status).toBe(404);
    expect((await get('/admin/categories/nope')).status).toBe(404);
    expect((await del('/admin/categories/category-1')).body.error.code).toBe('RESOURCE_IN_USE');
    expect((await del('/admin/categories/nope')).status).toBe(404);
    expect((await del(`/admin/categories/${created.body.data.id}`)).body.data.deleted).toBe(true);
  });

  it('manages products, variants and publishing', async () => {
    const { get, post, patch, del } = api();
    expect((await get('/admin/products?search=cat&status=active&categoryId=category-2&supplierId=supplier-2&isRecommended=false&availability=in_stock&sort=-price')).body.meta.total).toBe(1);
    expect((await get('/admin/products?availability=out')).body.meta.total).toBe(1);
    expect((await post('/admin/products', {})).status).toBe(422);
    const draft = {
      name: { ar: 'جديد', en: 'Brand new' }, description: { ar: 'و', en: 'd' }, categoryId: 'category-1', price: 10_000, supplierCost: 6000, seo: { title: { ar: 'a', en: 'b' }, description: { ar: 'a', en: 'b' }, keywords: { ar: [], en: [] } },
      variants: [{ sku: 'N-1', quantity: 3 }], discount: { type: 'fixed', value: 1000 },
    };
    expect((await post('/admin/products', { ...draft, categoryId: 'nope' })).body.error.code).toBe('CATALOG_REFERENCE_INVALID');
    expect((await post('/admin/products', { ...draft, supplierId: 'nope' })).status).toBe(422);
    expect((await post('/admin/products', { ...draft, mediaIds: ['nope'] })).status).toBe(422);
    expect((await post('/admin/products', { ...draft, slug: 'dog-food' })).body.error.code).toBe('SLUG_ALREADY_EXISTS');
    expect((await post('/admin/products', { ...draft, status: 'active' })).body.error.code).toBe('PRODUCT_INCOMPLETE');
    const created = await post('/admin/products', draft);
    const { id } = created.body.data;
    expect(created.body.data).toMatchObject({ slug: 'brand-new', status: 'draft', salePrice: 9000, totalQuantity: 3 });
    expect((await post('/admin/products', { ...draft, name: { ar: 'ب', en: 'Complete' }, status: 'active', supplierId: 'supplier-1', mediaIds: ['media-1'] })).status).toBe(201);
    expect((await post('/admin/products', { ...draft, name: { ar: 'م', en: 'Mixed' }, variants: [{ sku: 'M', color: 'red', size: 'S', quantity: 1, imageIds: ['media-1'] }, {}] })).body.data.variants).toHaveLength(2);
    expect((await get(`/admin/products/${id}`)).body.data.id).toBe(id);
    expect((await get('/admin/products/nope')).status).toBe(404);
    expect((await patch(`/admin/products/${id}`, { categoryId: 'nope' })).status).toBe(422);
    expect((await patch(`/admin/products/${id}`, { slug: 'dog-food' })).status).toBe(409);
    expect((await patch(`/admin/products/${id}`, { price: 20_000, discount: null, mediaIds: ['media-1'], supplierId: 'supplier-1' })).body.data).toMatchObject({ salePrice: 20_000, discountActive: false });
    expect((await patch(`/admin/products/${id}`, { discount: { type: 'percentage', value: 10, endsAt: '2027-01-01T00:00:00.000Z' } })).body.data.salePrice).toBe(18_000);
    expect((await patch('/admin/products/nope', {})).status).toBe(404);
    expect((await patch('/admin/products/nope/status', { status: 'active' })).status).toBe(404);
    expect((await patch(`/admin/products/${id}/status`, { status: 'active' })).body.data.status).toBe('active');
    expect((await patch('/admin/products/product-1/status', { status: 'archived' })).body.data.status).toBe('archived');
    const bare = await post('/admin/products', { ...draft, name: { ar: 'ج', en: 'Bare' } });
    expect((await patch(`/admin/products/${bare.body.data.id}/status`, { status: 'active' })).body.error.details).toHaveLength(2);
    expect((await post(`/admin/products/${id}/variants`, {})).status).toBe(422);
    expect((await post('/admin/products/nope/variants', { quantity: 1 })).status).toBe(404);
    await post(`/admin/products/${id}/variants`, { sku: 'S', color: 'red', size: 'L', quantity: 2, imageIds: ['media-1'] });
    const extra = await post(`/admin/products/${id}/variants`, { quantity: 4, size: 'L' });
    const variantId = extra.body.data.variants[2].id;
    expect((await patch(`/admin/products/${id}/variants/${variantId}`, { quantity: 9 })).body.data.totalQuantity).toBe(14);
    const byAvailable = (await patch(`/admin/products/${id}/variants/${variantId}`, { available: 4 })).body.data.variants[2];
    expect([byAvailable.available, byAvailable.quantity, byAvailable.reserved]).toEqual([4, 4, 0]);
    expect((await patch(`/admin/products/${id}/variants/${variantId}`, { size: 'XL' })).body.data.variants[2]).toMatchObject({ size: 'XL', available: 4 });
    expect((await patch(`/admin/products/${id}/variants/nope`, {})).status).toBe(404);
    expect((await del(`/admin/products/${id}/variants/${variantId}`)).status).toBe(200);
    expect((await del(`/admin/products/${id}/variants/nope`)).status).toBe(404);
    await del(`/admin/products/${id}/variants/${extra.body.data.variants[1].id}`);
    expect((await del(`/admin/products/${id}/variants/${extra.body.data.variants[0].id}`)).status).toBe(422);
    expect((await del(`/admin/products/${id}`)).body.error.code).toBe('RESOURCE_IN_USE');
    expect((await del('/admin/products/nope')).status).toBe(404);
    expect((await del(`/admin/products/${bare.body.data.id}`)).body.data.deleted).toBe(true);
  });

  it('uploads, replaces, lists and deletes media', async () => {
    const { get, call, del } = api();
    expect((await call('POST', '/admin/media', new FormData())).status).toBe(422);
    expect((await call('POST', '/admin/media', { not: 'multipart' })).status).toBe(422);
    expect((await call('POST', '/admin/media', upload('text/plain'))).status).toBe(415);
    expect((await call('POST', '/admin/media', upload('image/png', 6 * 1024 * 1024))).status).toBe(413);
    const created = await call('POST', '/admin/media', upload());
    expect(created.status).toBe(201);
    const { id } = created.body.data;
    expect((await get(`/admin/media/${id}`)).body.data.attached).toBe(false);
    expect((await get('/admin/media/nope')).status).toBe(404);
    expect((await get('/admin/media?attached=false&kind=image')).body.meta.total).toBe(2);
    expect((await call('PUT', '/admin/media/nope/file', upload())).status).toBe(404);
    expect((await call('PUT', '/admin/media/media-1/file', new FormData())).status).toBe(422);
    expect((await call('PUT', '/admin/media/media-1/file', upload())).body.data.attached).toBe(true);
    expect((await del('/admin/media/media-1')).body.error.code).toBe('RESOURCE_IN_USE');
    expect((await del('/admin/media/nope')).status).toBe(404);
    expect((await del(`/admin/media/${id}`)).body.data.deleted).toBe(true);
  });
});

describe('people and partners', () => {
  it('lists customers and updates block, notes and tags', async () => {
    const { get, post, patch } = api();
    expect((await get('/admin/customers?search=omar&status=active&tag=vip&sort=firstName')).body.meta.total).toBe(1);
    expect((await get('/admin/customers/customer-1')).body.data.addresses).toHaveLength(1);
    expect((await get('/admin/customers/nope')).status).toBe(404);
    expect((await post('/admin/customers/customer-2/block', { reason: 'fraud' })).body.data).toMatchObject({ status: 'blocked', blockReason: 'fraud' });
    expect((await post('/admin/customers/customer-3/block')).body.data.blockReason).toBeNull();
    expect((await post('/admin/customers/customer-2/unblock')).body.data.status).toBe('active');
    expect((await post('/admin/customers/nope/block')).status).toBe(404);
    expect((await patch('/admin/customers/customer-2/notes', { notes: 'hi' })).body.data.notes).toBe('hi');
    expect((await patch('/admin/customers/customer-2/notes', { notes: 'x'.repeat(2001) })).status).toBe(422);
    expect((await patch('/admin/customers/nope/notes', { notes: 'x' })).status).toBe(404);
    expect((await patch('/admin/customers/customer-2/tags', { tags: ['a'] })).body.data.tags).toEqual(['a']);
    expect((await patch('/admin/customers/customer-2/tags', { tags: 'a' })).status).toBe(422);
    expect((await patch('/admin/customers/nope/tags', { tags: [] })).status).toBe(404);
  });

  it('manages suppliers and exposes their products and payments', async () => {
    const { get, post, patch, del } = api();
    expect((await get('/admin/suppliers?search=green&isActive=true')).body.meta.total).toBe(1);
    await post('/admin/suppliers', { name: 'Solo' });
    expect((await get('/admin/suppliers?search=solo')).body.meta.total).toBe(1);
    expect((await post('/admin/suppliers', {})).status).toBe(422);
    const created = await post('/admin/suppliers', { name: 'New Supplier', company: 'C', phone: '+962790000000', isActive: false });
    expect(created.body.data.isActive).toBe(false);
    expect((await post('/admin/suppliers', { name: 'Min' })).body.data.company).toBeNull();
    const detail = await get('/admin/suppliers/supplier-1');
    expect(detail.body.data).toMatchObject({ products: { total: 3 }, performance: { orders: expect.any(Number) } });
    expect((await get(`/admin/suppliers/${created.body.data.id}`)).body.data.performance.problemRate).toBe(0);
    expect((await get('/admin/suppliers/supplier-1/products')).body.meta.total).toBe(3);
    expect((await get('/admin/suppliers/nope/products')).status).toBe(404);
    expect((await get('/admin/suppliers/supplier-1/payments?status=PENDING')).body.data.length).toBeGreaterThan(0);
    expect((await get('/admin/suppliers/supplier-1/payments')).status).toBe(200);
    expect((await get('/admin/suppliers/nope/payments')).status).toBe(404);
    expect((await patch('/admin/suppliers/supplier-1', { notes: 'ok' })).body.data.notes).toBe('ok');
    expect((await del('/admin/suppliers/supplier-1')).body.error.code).toBe('RESOURCE_IN_USE');
    expect((await del(`/admin/suppliers/${created.body.data.id}`)).status).toBe(200);
  });

  it('manages delivery companies, zone costs and settlements', async () => {
    const { get, post, patch, del } = api();
    expect((await get('/admin/delivery-companies?search=fast')).body.meta.total).toBe(1);
    expect((await post('/admin/delivery-companies', {})).status).toBe(422);
    const created = await post('/admin/delivery-companies', { name: 'Quick', isActive: false, phone: '1' });
    expect((await post('/admin/delivery-companies', { name: 'Min' })).status).toBe(201);
    expect((await get('/admin/delivery-companies/company-1')).body.data.balance).toMatchObject({ count: expect.any(Number) });
    expect((await patch('/admin/delivery-companies/company-2', { notes: 'x' })).status).toBe(200);
    expect((await del('/admin/delivery-companies/company-1')).body.error.code).toBe('RESOURCE_IN_USE');
    expect((await del(`/admin/delivery-companies/${created.body.data.id}`)).status).toBe(200);
    const settlements = await get('/admin/delivery-companies/company-1/settlements?status=PENDING');
    expect(settlements.body.meta.pending).toHaveProperty('net');
    expect((await get('/admin/delivery-companies/company-1/settlements')).status).toBe(200);
    expect((await get('/admin/delivery-companies/nope/settlements')).status).toBe(404);
  });

  it('sets and clears zone costs', async () => {
    const { call } = api();
    const put = (path: string, body: unknown) => call('PUT', path, body);
    expect((await put('/admin/delivery-companies/nope/zone-costs/area-1', { cost: 1 })).status).toBe(404);
    expect((await put('/admin/delivery-companies/company-1/zone-costs/nope', { cost: 1 })).body.error.code).toBe('CATALOG_REFERENCE_INVALID');
    expect((await put('/admin/delivery-companies/company-1/zone-costs/area-2', { cost: 1.5 })).status).toBe(422);
    expect((await put('/admin/delivery-companies/company-1/zone-costs/area-2', { cost: 2000 })).body.data.zoneCosts).toHaveLength(2);
    expect((await call('DELETE', '/admin/delivery-companies/company-1/zone-costs/area-2')).body.data.zoneCosts).toHaveLength(1);
    expect((await call('DELETE', '/admin/delivery-companies/nope/zone-costs/area-2')).status).toBe(404);
  });
});

describe('places and content', () => {
  it('manages cities and areas', async () => {
    const { get, post, patch, del } = api();
    expect((await get('/admin/locations/cities?search=amman&isActive=true')).body.meta.total).toBe(1);
    expect((await post('/admin/locations/cities', {})).status).toBe(422);
    const city = await post('/admin/locations/cities', { name: { ar: 'مأدبا', en: 'Madaba' }, sortOrder: 4, isActive: false });
    expect((await post('/admin/locations/cities', { name: { ar: 'ك', en: 'Karak' } })).body.data.isActive).toBe(true);
    expect((await del('/admin/locations/cities/city-1')).body.error.code).toBe('RESOURCE_IN_USE');
    expect((await del(`/admin/locations/cities/${city.body.data.id}`)).status).toBe(200);
    expect((await get('/admin/locations/areas?cityId=city-1&sort=-deliveryFee')).body.data[0].name.en).toBe('Abdoun');
    expect((await get('/admin/locations/areas')).body.meta.total).toBe(4);
    expect((await get('/admin/locations/areas?search=jubeiha')).body.meta.total).toBe(1);
    expect((await post('/admin/locations/areas', {})).status).toBe(422);
    const area = await post('/admin/locations/areas', { cityId: 'city-1', name: { ar: 'ت', en: 'Tla' }, deliveryFee: 2200 });
    expect((await patch(`/admin/locations/areas/${area.body.data.id}`, { deliveryFee: 2300 })).body.data.deliveryFee).toBe(2300);
    expect((await del('/admin/locations/areas/area-1')).body.error.code).toBe('RESOURCE_IN_USE');
    expect((await del(`/admin/locations/areas/${area.body.data.id}`)).status).toBe(200);
  });

  it('moderates reviews and sends broadcasts', async () => {
    const { get, post } = api();
    expect((await get('/admin/reviews?hidden=false&rating=5&search=cat&productId=product-4')).body.meta.total).toBe(1);
    expect((await get('/admin/reviews?hidden=true')).body.meta.total).toBe(1);
    expect((await get('/admin/reviews?sort=-rating')).body.data[0].rating).toBe(5);
    expect((await get('/admin/reviews/review-1')).body.data.id).toBe('review-1');
    expect((await get('/admin/reviews/nope')).status).toBe(404);
    expect((await post('/admin/reviews/review-1/hide', { reason: 'spam' })).body.data).toMatchObject({ hidden: true, hiddenReason: 'spam' });
    expect((await post('/admin/reviews/review-2/hide')).body.data.hiddenReason).toBeNull();
    expect((await post('/admin/reviews/review-1/unhide')).body.data.hidden).toBe(false);
    expect((await post('/admin/reviews/nope/hide')).status).toBe(404);
    expect((await post('/admin/reviews/nope/unhide')).status).toBe(404);
    expect((await post('/admin/notifications/broadcast', {})).body.error.details).toHaveLength(4);
    const sent = await post('/admin/notifications/broadcast', { title: { ar: 'ع', en: 'T' }, body: { ar: 'ن', en: 'B' } });
    expect(sent.status).toBe(202);
    expect((await get('/admin/notifications/broadcasts')).body.meta.total).toBe(3);
    expect((await get(`/admin/notifications/broadcasts/${sent.body.data.id}`)).body.data.status).toBe('pending');
    expect((await get('/admin/notifications/broadcasts/nope')).status).toBe(404);
  });

  it('manages banners and pages', async () => {
    const { get, post, patch, del, call } = api();
    expect((await get('/admin/banners?isActive=true')).body.meta.total).toBe(1);
    expect((await post('/admin/banners', {})).status).toBe(422);
    const banner = await post('/admin/banners', { title: { ar: 'ع', en: 'T' }, imageId: 'media-3', ctaLabel: { ar: 'a', en: 'b' }, ctaLink: '/x', subtitle: { ar: 'a', en: 'b' }, sortOrder: 3, isActive: false });
    expect(banner.body.data.image.id).toBe('media-3');
    expect((await post('/admin/banners', { title: { ar: 'ع', en: 'T' }, imageId: 'nope' })).body.data.image).toBeNull();
    expect((await patch(`/admin/banners/${banner.body.data.id}`, { imageId: 'nope' })).status).toBe(422);
    expect((await patch(`/admin/banners/${banner.body.data.id}`, { imageId: 'media-4', ctaLabel: null, ctaLink: null })).body.data.image.id).toBe('media-4');
    expect((await patch(`/admin/banners/${banner.body.data.id}`, { sortOrder: 1 })).body.data.image.id).toBe('media-4');
    expect((await del(`/admin/banners/${banner.body.data.id}`)).body.data.deleted).toBe(true);
    expect((await get('/admin/pages/about')).body.data.exists).toBe(true);
    expect((await get('/admin/pages/nope')).status).toBe(404);
    const page = { title: { ar: 'ع', en: 'T' }, content: { ar: 'ن', en: '' }, isPublished: true };
    expect((await call('PUT', '/admin/pages/nope', page)).status).toBe(404);
    expect((await call('PUT', '/admin/pages/terms', page)).body.error.details).toEqual([expect.objectContaining({ field: 'content.en' })]);
    expect((await call('PUT', '/admin/pages/terms', { ...page, isPublished: false })).body.data.exists).toBe(true);
    expect((await call('PUT', '/admin/pages/terms', { ...page, content: { ar: 'ن', en: 'b' } })).body.data.isPublished).toBe(true);
  });
});

describe('finance, dashboard and system', () => {
  it('reports finance, settles payments and nets a company', async () => {
    const { get, post, del } = api();
    const report = (await get('/admin/finance/report?from=2026-12-01&to=2026-12-31&bucket=week')).body.data;
    expect(report.totals.netSales).toBeGreaterThan(0);
    expect(report.series.length).toBeGreaterThan(3);
    expect((await get('/admin/finance/report?bucket=month')).body.data.series.length).toBeGreaterThan(0);
    expect((await get('/admin/finance/report?from=2026-12-31&to=2026-12-01')).status).toBe(422);
    const pending = await get('/admin/finance/supplier-payments?status=PENDING&supplierId=supplier-1');
    const row = pending.body.data[0];
    expect(pending.body.meta.pending.count).toBeGreaterThan(0);
    expect((await post('/admin/finance/supplier-payments/order-1/supplier-1')).body.error.code).toBe('FINANCE_NOT_SETTLEABLE');
    const path = `/admin/finance/supplier-payments/${row.orderId}/${row.supplierId}`;
    expect((await post(path, { amount: 500, reference: 'R1' })).body.data).toMatchObject({ status: 'SETTLED', reference: 'R1' });
    expect((await post(path)).body.error.code).toBe('FINANCE_ALREADY_SETTLED');
    expect((await del(path)).status).toBe(200);
    expect((await del(path)).status).toBe(404);
    expect((await post(path)).body.data.paidAmount).toBe(row.amountDue);
    expect((await get('/admin/finance/supplier-payments')).status).toBe(200);

    const rows = (await get('/admin/finance/delivery-settlements?status=PENDING&companyId=company-1&direction=RECEIVE')).body.data;
    expect(rows.length).toBeGreaterThan(0);
    const one = `/admin/finance/delivery-settlements/${rows[0].orderId}/${rows[0].attemptId}`;
    expect((await post('/admin/finance/delivery-settlements/order-1/none')).body.error.code).toBe('FINANCE_NOT_SETTLEABLE');
    expect((await post(one, { amount: 100 })).body.data.status).toBe('SETTLED');
    expect((await post(one)).body.error.code).toBe('FINANCE_ALREADY_SETTLED');
    expect((await del(one)).status).toBe(200);
    expect((await del(one)).status).toBe(404);
    expect((await post(one)).status).toBe(201);
    expect((await get('/admin/finance/delivery-settlements')).status).toBe(200);
    expect((await post('/admin/finance/delivery-companies/nope/net-settlement')).status).toBe(404);
    const net = await post('/admin/finance/delivery-companies/company-1/net-settlement', { note: 'n' });
    expect(net.body.data).toMatchObject({ companyId: 'company-1', net: expect.any(Number) });
    expect((await post('/admin/finance/delivery-companies/company-1/net-settlement')).body.data.shipments).toBe(0);
    expect((await get('/admin/finance/report')).body.data.supplierPaymentsMade).toBeGreaterThan(0);
  });

  it('serves the dashboard', async () => {
    const { get } = api();
    expect((await get('/admin/dashboard/cards?from=2026-12-01&to=2026-12-31')).body.data.orders.total).toBe(18);
    const charts = (await get('/admin/dashboard/charts?from=2026-12-01&to=2026-12-31&bucket=week&top=2')).body.data;
    expect(charts.salesByProduct.length).toBeLessThanOrEqual(2);
    expect(charts.ordersByStatus.length).toBeGreaterThan(5);
    expect((await get('/admin/dashboard/charts')).body.data.bucket).toBe('day');
    expect((await get('/admin/dashboard/charts?from=2026-12-30&to=2026-12-30')).body.data.ordersOverTime.length).toBe(1);
    expect((await get('/admin/dashboard/cards?from=2026-12-31&to=2026-12-01')).status).toBe(422);
    expect((await get('/admin/dashboard/charts?from=2026-12-31&to=2026-12-01')).status).toBe(422);
  });

  it('runs search tools, settings and the outbox', async () => {
    const { get, post, patch } = api();
    expect((await get('/admin/search/status')).body.data).toMatchObject({ engine: 'up', inSync: true, sync: { status: 'degraded' } });
    await post('/admin/products', { name: { ar: 'ب', en: 'Zed' }, description: { ar: 'و', en: 'd' }, categoryId: 'category-1', price: 1, supplierCost: 1, seo: {}, variants: [{ quantity: 1 }], status: 'active', supplierId: 'supplier-1', mediaIds: ['media-1'] });
    expect((await get('/admin/search/status')).body.data.inSync).toBe(false);
    const reconciled = await post('/admin/search/reconcile');
    expect(reconciled.body.data).toMatchObject({ missing: 1, fixed: 1 });
    expect((await get('/admin/search/status')).body.data.sync.lastReconcile.fixed).toBe(1);
    expect((await post('/admin/search/reindex')).status).toBe(202);
    await post('/admin/products/product-1/status', {});
    expect((await get('/admin/settings')).body.data).toHaveLength(4);
    expect((await patch('/admin/settings/nope', { value: 1 })).status).toBe(404);
    expect((await patch('/admin/settings/cart.maxItemQuantity', { value: 0 })).status).toBe(422);
    expect((await patch('/admin/settings/cart.maxItemQuantity', { value: 12 })).body.data.value).toBe(12);
    expect((await get('/admin/outbox/failed')).body.meta.total).toBe(2);
    expect((await post('/admin/outbox/retry', { ids: ['event-1'] })).body.data.retried).toBe(1);
    expect((await post('/admin/outbox/retry')).body.data.retried).toBe(1);
    expect((await get('/admin/search/status')).body.data.sync.status).toBe('ok');
  });
});

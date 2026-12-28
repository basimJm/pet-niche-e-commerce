import { beforeAll, describe, expect, it } from 'vitest';
import { AdminApi, BACKEND_URL } from './client';

const text = (ar: string, en: string) => ({ ar, en });
const suffix = Date.now().toString(36);

describe.skipIf(!BACKEND_URL)('admin API against the seeded dev backend', () => {
  const api = new AdminApi();

  beforeAll(async () => {
    expect(process.env.ADMIN_SEED_EMAIL, 'ADMIN_SEED_EMAIL').toBeTruthy();
    expect((await api.login()).status).toBe(200);
  });

  describe('auth', () => {
    it('rejects wrong credentials and missing tokens', async () => {
      const other = new AdminApi();
      const bad = await other.call('POST', '/auth/login', { email: 'nobody@example.test', password: 'wrong-password' }, { auth: false });
      expect(bad.status).toBe(401);
      expect(bad.body.error?.code).toBeTruthy();
      expect((await other.get('/orders')).status).toBe(401);
    });

    it('returns the profile, refreshes with the cookie and logs out', async () => {
      const me = await api.get('/auth/me');
      expect(me.status).toBe(200);
      expect(me.body.data).toMatchObject({ email: process.env.ADMIN_SEED_EMAIL, role: expect.any(String) });
      const session = new AdminApi();
      await session.login();
      expect(session.cookie).toMatch(/^admin_rt=/);
      const refreshed = await session.call('POST', '/auth/refresh', {}, { auth: false });
      expect(refreshed.status).toBe(200);
      expect(refreshed.body.data.accessToken).toEqual(expect.any(String));
      session.token = refreshed.body.data.accessToken;
      expect((await session.post('/auth/logout')).status).toBeLessThan(300);
      expect((await session.call('POST', '/auth/refresh', {}, { auth: false })).status).toBe(401);
    });
  });

  it('serves the dashboard cards and charts', async () => {
    const cards = await api.get('/dashboard/cards');
    expect(cards.status).toBe(200);
    expect(cards.body.data).toHaveProperty('orders.total');
    expect(cards.body.data).toHaveProperty('pendingSupplierPayments.amount');
    expect(cards.body.data).toHaveProperty('pendingDeliverySettlements.net');
    const charts = await api.get('/dashboard/charts');
    expect(charts.status).toBe(200);
    expect(Array.isArray(charts.body.data.revenueOverTime)).toBe(true);
  });

  describe('orders', () => {
    it('lists orders with customer name and phone and opens the detail', async () => {
      const list = await api.get('/orders?limit=50');
      expect(list.status).toBe(200);
      expect(list.body.meta).toMatchObject({ page: 1, total: expect.any(Number) });
      expect(list.body.data.length).toBeGreaterThan(5);
      const first = list.body.data[0];
      expect(first).toHaveProperty('customerName');
      expect(first).toHaveProperty('customerPhone');
      const detail = await api.get(`/orders/${first.id}`);
      expect(detail.status).toBe(200);
      expect(detail.body.data).toMatchObject({ id: first.id, orderNumber: first.orderNumber });
      expect(detail.body.data.timeline.length).toBeGreaterThan(0);
      expect((await api.get('/orders?status=CANCELLED')).body.data.every((o: any) => o.status === 'CANCELLED')).toBe(true);
    });

    it('applies a state-machine action and rejects an illegal one', async () => {
      const list = await api.get('/orders?status=NEW&limit=50');
      const order = list.body.data[0];
      expect(order, 'the seed has a NEW order').toBeTruthy();
      const illegal = await api.post(`/orders/${order.id}/transition`, { to: 'DELIVERED' });
      expect(illegal.status).toBe(409);
      expect(illegal.body.error?.code).toBe('ORDER_INVALID_TRANSITION');
      const note = await api.patch(`/orders/${order.id}/notes`, { notes: `integration ${suffix}` });
      expect(note.status).toBe(200);
      const moved = await api.post(`/orders/${order.id}/transition`, { to: 'CONFIRMED' });
      expect(moved.status).toBeLessThan(300);
      expect(moved.body.data.status).toBe('CONFIRMED');
      const back = await api.post(`/orders/${order.id}/correct-status`, { reason: 'integration test' });
      expect(back.status).toBeLessThan(300);
    });
  });

  describe('catalog', () => {
    let categoryId = '';

    it('creates, updates and deletes a category', async () => {
      const created = await api.post('/categories', { name: text(`فئة ${suffix}`, `Category ${suffix}`), description: text('وصف', 'Description') });
      expect(created.status).toBe(201);
      categoryId = created.body.data.id;
      const updated = await api.patch(`/categories/${categoryId}`, { name: text('فئة معدلة', `Edited ${suffix}`), isActive: false });
      expect(updated.status).toBe(200);
      expect(updated.body.data.isActive).toBe(false);
      expect((await api.get('/categories?search=Edited')).body.data.some((c: any) => c.id === categoryId)).toBe(true);
      expect((await api.del(`/categories/${categoryId}`)).status).toBe(200);
      expect((await api.get(`/categories/${categoryId}`)).status).toBe(404);
    });

    it('creates a draft product, changes its status rules and deletes it', async () => {
      const category = (await api.get('/categories')).body.data[0];
      const product = await api.post('/products', {
        name: text(`منتج ${suffix}`, `Product ${suffix}`), description: text('وصف', 'Description'), categoryId: category.id, price: 5000, supplierCost: 3000,
        seo: { title: text('عنوان', 'Title'), description: text('وصف', 'Description') }, variants: [{ quantity: 3 }],
      });
      expect(product.status).toBe(201);
      expect(product.body.data.status).toBe('draft');
      const id = product.body.data.id;
      const edited = await api.patch(`/products/${id}`, { price: 5500 });
      expect(edited.body.data.price).toBe(5500);
      const publish = await api.patch(`/products/${id}/status`, { status: 'active' });
      expect(publish.status).toBe(422);
      expect((await api.get(`/products?search=Product ${suffix}`)).status).toBe(200);
      expect((await api.del(`/products/${id}`)).status).toBe(200);
    });

    it('lists products and media', async () => {
      const products = await api.get('/products?limit=5');
      expect(products.status).toBe(200);
      expect(products.body.data[0]).toHaveProperty('variants');
      const media = await api.get('/media?limit=5');
      expect(media.status).toBe(200);
      expect(media.body.data[0]).toMatchObject({ id: expect.any(String) });
    });

    it('uploads and deletes a media file', async () => {
      const png = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'));
      const form = new FormData();
      form.set('file', new File([png], 'dot.png', { type: 'image/png' }));
      const res = await fetch(`${process.env.BACKEND_URL}/api/v1/admin/media`, { method: 'POST', headers: { authorization: `Bearer ${api.token}` }, body: form });
      const body = (await res.json()) as { data: { id: string } };
      expect([201, 422]).toContain(res.status);
      if (res.status === 201) expect((await api.del(`/media/${body.data.id}`)).status).toBe(200);
    });
  });

  describe('customers', () => {
    it('lists, filters, tags, annotates and blocks a customer', async () => {
      const list = await api.get('/customers');
      expect(list.status).toBe(200);
      expect(list.body.data.length).toBeGreaterThanOrEqual(5);
      const customer = list.body.data[0];
      const detail = await api.get(`/customers/${customer.id}`);
      expect(detail.body.data.addresses).toEqual(expect.any(Array));
      expect((await api.patch(`/customers/${customer.id}/tags`, { tags: ['integration'] })).status).toBe(200);
      expect((await api.get('/customers?tag=integration')).body.data.map((c: any) => c.id)).toContain(customer.id);
      expect((await api.get('/customers/tags')).body.data).toContain('integration');
      expect((await api.patch(`/customers/${customer.id}/tags`, { tags: [] })).status).toBe(200);
      expect((await api.patch(`/customers/${customer.id}/notes`, { notes: 'integration' })).status).toBe(200);
      expect((await api.post(`/customers/${customer.id}/block`, { reason: 'integration' })).status).toBe(201);
      expect((await api.get(`/customers?status=blocked`)).body.data.map((c: any) => c.id)).toContain(customer.id);
      expect((await api.post(`/customers/${customer.id}/unblock`)).status).toBe(201);
    });
  });

  it('answers wrong credentials in the language asked for', async () => {
    const ask = async (locale: string) => {
      const res = await fetch(`${process.env.BACKEND_URL}/api/v1/admin/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json', 'accept-language': locale }, body: JSON.stringify({ email: 'nobody@example.test', password: 'wrong-password' }) });
      return ((await res.json()) as { error: { message: string } }).error.message;
    };
    const [en, ar] = [await ask('en'), await ask('ar')];
    expect(en).not.toEqual(ar);
    expect(en).toMatch(/[A-Za-z]/);
  });

  describe('partners', () => {
    it('creates and removes a supplier', async () => {
      const list = await api.get('/suppliers');
      expect(list.body.data.length).toBeGreaterThanOrEqual(3);
      const detail = await api.get(`/suppliers/${list.body.data[0].id}`);
      expect(detail.body.data).toHaveProperty('outstanding.amount');
      expect((await api.get(`/suppliers/${list.body.data[0].id}/products`)).status).toBe(200);
      expect((await api.get(`/suppliers/${list.body.data[0].id}/payments`)).status).toBe(200);
      const created = await api.post('/suppliers', { name: `Supplier ${suffix}` });
      expect(created.status).toBe(201);
      expect((await api.patch(`/suppliers/${created.body.data.id}`, { isActive: false })).body.data.isActive).toBe(false);
      expect((await api.del(`/suppliers/${created.body.data.id}`)).status).toBe(200);
    });

    it('manages a delivery company and its zone costs', async () => {
      const created = await api.post('/delivery-companies', { name: `Courier ${suffix}` });
      expect(created.status).toBe(201);
      const id = created.body.data.id;
      const area = (await api.get('/locations/areas')).body.data[0];
      expect((await api.put(`/delivery-companies/${id}/zone-costs/${area.id}`, { cost: 1200 })).status).toBe(200);
      expect((await api.get(`/delivery-companies/${id}`)).body.data.zoneCosts).toEqual([{ areaId: area.id, cost: 1200 }]);
      expect((await api.del(`/delivery-companies/${id}/zone-costs/${area.id}`)).status).toBe(200);
      expect((await api.get(`/delivery-companies/${id}/settlements`)).status).toBe(200);
      expect((await api.del(`/delivery-companies/${id}`)).status).toBe(200);
    });
  });

  describe('finance', () => {
    it('reports totals and lists payables with the pending balance', async () => {
      const report = await api.get('/finance/report?bucket=month');
      expect(report.status).toBe(200);
      expect(report.body.data).toHaveProperty('totals.netSales');
      const payments = await api.get('/finance/supplier-payments?status=PENDING');
      expect(payments.status).toBe(200);
      expect(payments.body.meta).toHaveProperty('pending');
      expect((await api.get('/finance/delivery-settlements')).status).toBe(200);
    });

    it('settles and undoes a supplier payment', async () => {
      const row = (await api.get('/finance/supplier-payments?status=PENDING')).body.data[0];
      if (!row) return;
      const paid = await api.post(`/finance/supplier-payments/${row.orderId}/${row.supplierId}`, { reference: 'integration' });
      expect(paid.status).toBe(201);
      expect((await api.del(`/finance/supplier-payments/${row.orderId}/${row.supplierId}`)).status).toBe(200);
    });
  });

  describe('locations', () => {
    it('creates, edits and deletes a city with an area', async () => {
      const city = await api.post('/locations/cities', { name: text(`مدينة ${suffix}`, `City ${suffix}`) });
      expect(city.status).toBe(201);
      const area = await api.post('/locations/areas', { cityId: city.body.data.id, name: text('منطقة', `Area ${suffix}`), deliveryFee: 2000 });
      expect(area.status).toBe(201);
      expect((await api.patch(`/locations/areas/${area.body.data.id}`, { deliveryFee: 2500 })).body.data.deliveryFee).toBe(2500);
      const blocked = await api.del(`/locations/cities/${city.body.data.id}`);
      expect(blocked.status).toBe(409);
      expect(blocked.body.error?.code).toBe('RESOURCE_IN_USE');
      expect((await api.del(`/locations/areas/${area.body.data.id}`)).status).toBe(200);
      expect((await api.del(`/locations/cities/${city.body.data.id}`)).status).toBe(200);
    });
  });

  describe('content', () => {
    it('moderates a review with product names', async () => {
      const list = await api.get('/reviews');
      expect(list.status).toBe(200);
      const review = list.body.data[0];
      expect(review).toHaveProperty('productName');
      expect(review).toHaveProperty('productSlug');
      expect((await api.post(`/reviews/${review.id}/hide`, { reason: 'integration' })).body.data.hidden).toBe(true);
      expect((await api.post(`/reviews/${review.id}/unhide`)).body.data.hidden).toBe(false);
    });

    it('creates, edits and deletes a banner', async () => {
      const image = (await api.get('/media?attached=false&kind=image')).body.data[0];
      if (!image) return;
      const created = await api.post('/banners', { title: text('لافتة', `Banner ${suffix}`), imageId: image.id, isActive: false });
      expect(created.status).toBe(201);
      expect((await api.patch(`/banners/${created.body.data.id}`, { sortOrder: 9 })).body.data.sortOrder).toBe(9);
      expect((await api.del(`/banners/${created.body.data.id}`)).status).toBe(200);
    });

    it('lists the seven pages and rewrites one', async () => {
      const pages = await api.get('/pages');
      expect(pages.body.data).toHaveLength(7);
      const page = pages.body.data.find((p: any) => p.exists);
      const saved = await api.put(`/pages/${page.slug}`, { title: page.title, content: page.content, isPublished: page.isPublished });
      expect(saved.status).toBe(200);
      const missing = await api.get('/pages/not-a-page');
      expect(missing.status).toBe(404);
      expect(missing.body.error?.code).toBe('RESOURCE_NOT_FOUND');
    });

    it('sends and lists a broadcast', async () => {
      const sent = await api.post('/notifications/broadcast', { title: text('اختبار', `Test ${suffix}`), body: text('نص', 'Body') });
      expect(sent.status).toBe(202);
      expect((await api.get('/notifications/broadcasts')).body.data.some((b: any) => b.id === sent.body.data.id)).toBe(true);
    });
  });

  describe('settings and system', () => {
    it('reads and updates a setting within its limits', async () => {
      const settings = (await api.get('/settings')).body.data;
      const setting = settings[0];
      expect(setting).toMatchObject({ key: expect.any(String), min: expect.any(Number), max: expect.any(Number) });
      expect((await api.patch(`/settings/${setting.key}`, { value: setting.value })).status).toBe(200);
      expect((await api.patch(`/settings/${setting.key}`, { value: setting.max + 1 })).status).toBe(422);
    });

    it('reports search status, reconciles, reindexes and lists failed events', async () => {
      const status = await api.get('/search/status');
      expect(status.body.data).toHaveProperty('engine');
      expect((await api.post('/search/reconcile')).status).toBeLessThan(300);
      expect((await api.post('/search/reindex')).status).toBe(202);
      const failed = await api.get('/outbox/failed');
      expect(failed.status).toBe(200);
      expect((await api.post('/outbox/retry', {})).body.data).toHaveProperty('retried');
    });
  });
});

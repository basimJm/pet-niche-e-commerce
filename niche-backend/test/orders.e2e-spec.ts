import type { INestApplication } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { Redis } from 'ioredis';
import { Types, type Connection } from 'mongoose';
import sharp from 'sharp';
import request from 'supertest';
import { AdminAuthService } from '../src/admins/application/admin-auth.service.js';
import { AppModule } from '../src/app.module.js';
import { Mailer } from '../src/shared/application/mailer.js';
import { OrderProcessor } from '../src/orders/infrastructure/order.processor.js';
import { SearchEngine } from '../src/search/application/search-engine.js';
import { configureApp } from '../src/configure-app.js';

const A = '/api/v1/admin';
const C = '/api/v1/customer';
const PRIVATE = ['supplierCost', 'supplierId', 'supplier', 'notes'];

describe('orders (e2e)', () => {
  let app: INestApplication;
  let db: Connection;
  let redis: Redis;
  let adminToken: string;
  let supplierId: string;
  let categoryId: string;
  let cityId: string;
  let areaId: string;
  let png: Buffer;
  let alice: string;
  let bob: string;
  let aliceAddress: string;
  let bobAddress: string;
  const http = () => request(app.getHttpServer());
  const admin = (r: request.Test) => r.set('Authorization', `Bearer ${adminToken}`);
  const as = (token: string, r: request.Test) => r.set('Authorization', `Bearer ${token}`);

  beforeEach(async () => {
    const keys = await redis.keys('rl:*');
    if (keys.length) await redis.del(...keys);
  });

  async function register(phone: string) {
    const keys = await redis.keys('rl:*');
    if (keys.length) await redis.del(...keys);
    await http().post(`${C}/auth/otp/request`).send({ phone }).expect(200);
    const verified = await http().post(`${C}/auth/otp/verify`).send({ phone, code: '123456' }).expect(200);
    const res = await http()
      .post(`${C}/auth/register/complete`)
      .send({ registrationToken: verified.body.data.registrationToken, firstName: 'A', lastName: 'B', address: { cityId, areaId, street: 'Main' } })
      .expect(201);
    return res.body.data.accessToken as string;
  }

  async function product(body: Record<string, unknown>) {
    const imageId = (await admin(http().post(`${A}/media`)).attach('file', png, 'a.png').expect(201)).body.data.id;
    const res = await admin(http().post(`${A}/products`)).send({
      name: { ar: 'محفظة', en: 'Wallet' },
      description: { ar: 'وصف', en: 'Desc' },
      price: 10000,
      categoryId,
      supplierId,
      supplierCost: 4000,
      seo: { title: { ar: 'ع', en: 'T' }, description: { ar: 'و', en: 'D' }, keywords: { ar: [], en: [] } },
      mediaIds: [imageId],
      variants: [{ quantity: 5 }],
      status: 'active',
      ...body,
    });
    if (res.status !== 201) throw new Error(JSON.stringify(res.body));
    return res.body.data as { id: string; variants: { id: string }[] };
  }

  beforeAll(async () => {
    redis = new Redis(process.env.REDIS_URL!);
    await redis.flushdb();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ bodyParser: false });
    configureApp(app);
    await app.init();
    db = app.get<Connection>(getConnectionToken());
    for (const name of ['admins', 'customers', 'addresses', 'refresh_tokens', 'categories', 'products', 'media', 'suppliers', 'cities', 'areas', 'carts', 'wishlist_items', 'settings', 'outbox_events', 'orders', 'idempotency_keys', 'notifications', 'counters', 'delivery_companies']) {
      await db.collection(name).deleteMany({});
    }
    const city = await db.collection('cities').insertOne({ name: { ar: 'عمّان', en: 'Amman' }, isActive: true });
    const area = await db.collection('areas').insertOne({ cityId: city.insertedId, name: { ar: 'عبدون', en: 'Abdoun' }, deliveryFee: 200, isActive: true });
    cityId = city.insertedId.toString();
    areaId = area.insertedId.toString();
    supplierId = (await db.collection('suppliers').insertOne({ name: 'Acme' })).insertedId.toString();
    await app.get(AdminAuthService).ensureAdmin('boss@example.test', 'a-long-password-1', 'Boss');
    adminToken = (await http().post(`${A}/auth/login`).send({ email: 'boss@example.test', password: 'a-long-password-1' }).expect(200)).body.data.accessToken;
    categoryId = (await admin(http().post(`${A}/categories`)).send({ name: { ar: 'محافظ', en: 'Wallets' }, description: { ar: 'و', en: 'w' } }).expect(201)).body.data.id;
    png = await sharp({ create: { width: 400, height: 400, channels: 3, background: '#336699' } }).png().toBuffer();
    alice = await register('0791111111');
    bob = await register('0792222222');
    aliceAddress = (await as(alice, http().get(`${C}/addresses`)).expect(200)).body.data[0].id;
    bobAddress = (await as(bob, http().get(`${C}/addresses`)).expect(200)).body.data[0].id;
  });

  afterAll(async () => {
    await app.close();
    await redis.quit();
  });

  const stockOf = async (id: string) => (await db.collection('products').findOne({ _id: new Types.ObjectId(id) }))!.variants[0].quantity as number;
  const buy = (token: string, key: string, body: Record<string, unknown> = {}) => as(token, http().post(`${C}/orders`)).set('Idempotency-Key', key).send({ addressId: aliceAddress, ...body });
  const waitFor = async (check: () => Promise<boolean>) => {
    for (let i = 0; i < 40; i++) {
      if (await check()) return true;
      await new Promise((r) => setTimeout(r, 250));
    }
    return false;
  };

  const waitForEvent = async (orderId: string, type: string) => {
    let id: Types.ObjectId | undefined;
    await waitFor(async () => {
      id = (await db.collection('outbox_events').findOne({ aggregateId: orderId, type }, { sort: { _id: -1 } }))?._id;
      return id !== undefined;
    });
    return id!;
  };

  async function placeOrder(quantity = 1, key = `k-${Math.random()}`) {
    const p = await product({ variants: [{ quantity: 5 }] });
    const res = await buy(alice, key, { buyNow: { productId: p.id, variantId: p.variants[0]!.id, quantity } }).expect(201);
    return { p, order: res.body.data };
  }

  it('confirms from the cart: stock down, cart cleared, fee from the area, number generated', async () => {
    const p = await product({ variants: [{ quantity: 5 }] });
    await as(alice, http().post(`${C}/cart/items`)).send({ productId: p.id, variantId: p.variants[0]!.id, quantity: 2 }).expect(201);
    const res = await buy(alice, 'cart-1').expect(201);
    expect(res.body.data).toMatchObject({ status: 'RECEIVED', total: 20200, deliveryFee: 200, subtotal: 20000 });
    expect(res.body.data.orderNumber).toMatch(/^ORD-\d{6}$/);
    expect(await stockOf(p.id)).toBe(3);
    expect((await as(alice, http().get(`${C}/cart`)).expect(200)).body.data.items).toEqual([]);
    const byNumber = await as(alice, http().get(`${C}/orders/${res.body.data.orderNumber}`)).expect(200);
    expect(byNumber.body.data.id).toBe(res.body.data.id);
  });

  it('buy now leaves the cart untouched', async () => {
    const inCart = await product({});
    await as(alice, http().post(`${C}/cart/items`)).send({ productId: inCart.id, variantId: inCart.variants[0]!.id, quantity: 1 }).expect(201);
    await placeOrder(1);
    expect((await as(alice, http().get(`${C}/cart`)).expect(200)).body.data.items).toHaveLength(1);
    await as(alice, http().delete(`${C}/cart`)).expect(200);
  });

  it('requires the idempotency key, replays the same order and rejects a reused key', async () => {
    await buy(alice, '', {}).expect(422);
    const p = await product({});
    const body = { buyNow: { productId: p.id, variantId: p.variants[0]!.id, quantity: 1 } };
    const first = await buy(alice, 'same', body).expect(201);
    const again = await buy(alice, 'same', body).expect(201);
    expect(again.body.data.id).toBe(first.body.data.id);
    expect(await stockOf(p.id)).toBe(4);
    const other = await buy(alice, 'same', { buyNow: { ...body.buyNow, quantity: 2 } }).expect(422);
    expect(other.body.error.code).toBe('IDEMPOTENCY_KEY_REUSED');
  });

  it('sells the last item once when two customers race', async () => {
    const p = await product({ variants: [{ quantity: 1 }] });
    const body = { buyNow: { productId: p.id, variantId: p.variants[0]!.id, quantity: 1 } };
    const results = await Promise.all([buy(alice, 'race-a', body), buy(alice, 'race-b', body)]);
    expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([201, 409]);
    expect(await stockOf(p.id)).toBe(0);
  });

  it('refuses a stale expected total and an empty cart', async () => {
    const p = await product({});
    const stale = await buy(alice, 'stale', { buyNow: { productId: p.id, variantId: p.variants[0]!.id, quantity: 1 }, expectedTotal: 1 }).expect(409);
    expect(stale.body.error.code).toBe('ORDER_TOTAL_CHANGED');
    expect((await buy(alice, 'empty').expect(422)).body.error.code).toBe('CART_EMPTY');
  });

  it('never leaks private fields to the customer and isolates customers', async () => {
    const { order } = await placeOrder(1);
    const detail = await as(alice, http().get(`${C}/orders/${order.id}`)).expect(200);
    const list = await as(alice, http().get(`${C}/orders`)).expect(200);
    for (const text of [JSON.stringify(detail.body), JSON.stringify(list.body)]) {
      for (const field of [...PRIVATE, 'fulfill', 'timeline":[{"id', 'actor', 'version']) expect(text).not.toContain(`"${field}`);
    }
    await as(bob, http().get(`${C}/orders/${order.id}`)).expect(404);
    await as(bob, http().post(`${C}/orders/${order.id}/cancel`)).expect(404);
    expect((await as(bob, http().get(`${C}/orders`)).expect(200)).body.data).toEqual([]);
  });

  it('cancelling restores stock exactly once', async () => {
    const { p, order } = await placeOrder(2);
    expect(await stockOf(p.id)).toBe(3);
    await as(alice, http().post(`${C}/orders/${order.id}/cancel`)).expect(201);
    expect(await stockOf(p.id)).toBe(5);
    const again = await as(alice, http().post(`${C}/orders/${order.id}/cancel`)).expect(409);
    expect(again.body.error.code).toBe('ORDER_CANNOT_CANCEL');
    expect(await stockOf(p.id)).toBe(5);
  });

  it('admin moves an order along; invalid moves are refused; customer cancel loses once preparing', async () => {
    const { order } = await placeOrder(1);
    const T = `${A}/orders/${order.id}`;
    const bad = await admin(http().post(`${T}/transition`)).send({ to: 'DELIVERED' }).expect(409);
    expect(bad.body.error.code).toBe('ORDER_INVALID_TRANSITION');
    await admin(http().post(`${T}/transition`)).send({ to: 'CONFIRMED' }).expect(201);
    await admin(http().post(`${T}/transition`)).send({ to: 'SUPPLIER_ASSIGNED' }).expect(201);
    const detail = (await admin(http().get(T)).expect(200)).body.data;
    const supplier = detail.suppliers[0].supplierId;
    for (const status of ['ACCEPTED', 'PREPARING']) {
      await admin(http().patch(`${T}/suppliers/${supplier}`)).send({ status }).expect(200);
    }
    const now = (await admin(http().get(T)).expect(200)).body.data;
    expect(now).toMatchObject({ status: 'PREPARING', customerStatus: 'PREPARING', preparationStarted: true });
    expect(now.items[0].supplierCost).toBe(4000);
    const cancel = await as(alice, http().post(`${C}/orders/${order.id}/cancel`)).expect(409);
    expect(cancel.body.error.code).toBe('ORDER_CANNOT_CANCEL');
  });

  it('a customer cancel and an admin action cannot both win', async () => {
    const { order } = await placeOrder(1);
    await admin(http().post(`${A}/orders/${order.id}/transition`)).send({ to: 'CONFIRMED' }).expect(201);
    const results = await Promise.all([
      as(alice, http().post(`${C}/orders/${order.id}/cancel`)),
      admin(http().post(`${A}/orders/${order.id}/transition`)).send({ to: 'REJECTED', reason: 'x' }),
    ]);
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    const final = (await admin(http().get(`${A}/orders/${order.id}`)).expect(200)).body.data;
    expect(['CANCELLED', 'REJECTED']).toContain(final.status);
  });

  it('after-commit jobs email the admin and notify the customer, and a correction retracts the status notice', async () => {
    const { order } = await placeOrder(1);
    expect(await waitFor(async () => (await db.collection('notifications').countDocuments({ sourceKey: `order:${order.id}:created` })) === 1)).toBe(true);
    expect(await waitFor(async () => (await db.collection('outbox_events').countDocuments({ aggregateId: order.id, status: 'processed' })) >= 1)).toBe(true);
    await admin(http().post(`${A}/orders/${order.id}/transition`)).send({ to: 'CONFIRMED' }).expect(201);
    expect(await waitFor(async () => (await db.collection('notifications').countDocuments({ customerId: { $exists: true }, 'data.orderNumber': order.orderNumber, type: 'order.status' })) >= 2)).toBe(true);
    const fix = await admin(http().post(`${A}/orders/${order.id}/correct-status`)).send({ reason: 'mistake' }).expect(201);
    expect(fix.body.data.status).toBe('NEW');
    expect(await waitFor(async () => (await db.collection('notifications').countDocuments({ 'data.orderNumber': order.orderNumber, retracted: true })) === 1)).toBe(true);
    const timeline = (await as(alice, http().get(`${C}/orders/${order.id}`)).expect(200)).body.data.timeline;
    expect(timeline.map((t: { status: string }) => t.status)).toEqual(['RECEIVED']);
  });

  it('switching supplier moves stock between products and keeps the customer price', async () => {
    const { p, order } = await placeOrder(2);
    const replacement = await product({ variants: [{ quantity: 4 }], supplierCost: 4500 });
    const T = `${A}/orders/${order.id}`;
    await admin(http().post(`${T}/transition`)).send({ to: 'CONFIRMED' }).expect(201);
    await admin(http().post(`${T}/transition`)).send({ to: 'SUPPLIER_ASSIGNED' }).expect(201);
    const itemId = (await admin(http().get(T)).expect(200)).body.data.items[0].id;
    const res = await admin(http().post(`${T}/switch-supplier`)).send({ items: [{ itemId, productId: replacement.id, variantId: replacement.variants[0]!.id }] }).expect(201);
    expect(res.body.data.status).toBe('SUPPLIER_ASSIGNED');
    expect(res.body.data.items[0]).toMatchObject({ salePrice: 10000, supplierCost: 4500 });
    expect(await stockOf(p.id)).toBe(5);
    expect(await stockOf(replacement.id)).toBe(2);
    const customer = await as(alice, http().get(`${C}/orders/${order.id}`)).expect(200);
    expect(customer.body.data.items[0].salePrice).toBe(10000);
  });
  it('admin lists orders, edits shipment, notes and refunds, and settles finance for delivered and failed shipments', async () => {
    const companyId = (await db.collection('delivery_companies').insertOne({ name: 'Swift', isActive: true })).insertedId.toString();
    const deliver = async (final: 'DELIVERED' | 'DELIVERY_FAILED') => {
      const { order } = await placeOrder(1);
      const T = `${A}/orders/${order.id}`;
      await admin(http().post(`${T}/transition`)).send({ to: 'CONFIRMED' }).expect(201);
      await admin(http().post(`${T}/transition`)).send({ to: 'SUPPLIER_ASSIGNED' }).expect(201);
      const supplier = (await admin(http().get(T)).expect(200)).body.data.suppliers[0].supplierId;
      for (const status of ['ACCEPTED', 'PREPARING', 'READY']) await admin(http().patch(`${T}/suppliers/${supplier}`)).send({ status }).expect(200);
      await admin(http().post(`${T}/transition`)).send({ to: 'DELIVERY_ASSIGNED', companyId, cost: 300 }).expect(201);
      await admin(http().post(`${T}/transition`)).send({ to: 'SHIPPED' }).expect(201);
      await admin(http().post(`${T}/transition`)).send({ to: 'ON_DELIVERY', personName: 'A', personPhone: '1' }).expect(201);
      await admin(http().post(`${T}/transition`)).send({ to: final, reason: 'x' }).expect(201);
      return { id: order.id as string, supplier: supplier as string };
    };
    const ok = await deliver('DELIVERED');
    const T = `${A}/orders/${ok.id}`;
    const listed = await admin(http().get(`${A}/orders?status=DELIVERED&limit=5`)).expect(200);
    expect(listed.body.data.length).toBeGreaterThan(0);
    expect(listed.body.data[0]).toMatchObject({ customerName: 'A B', customerPhone: expect.stringMatching(/^\+962/), deliveryAreaName: expect.objectContaining({ ar: expect.any(String), en: expect.any(String) }), deliveryCityName: expect.objectContaining({ ar: expect.any(String), en: expect.any(String) }) });
    const place = { deliveryAreaName: expect.objectContaining({ ar: expect.any(String), en: expect.any(String) }), deliveryCityName: expect.objectContaining({ ar: expect.any(String), en: expect.any(String) }) };
    expect((await admin(http().get(T)).expect(200)).body.data).toMatchObject({ customerName: 'A B', customerPhone: expect.stringMatching(/^\+962/), ...place });
    expect((await admin(http().patch(`${T}/notes`)).send({ notes: 'place' }).expect(200)).body.data).toMatchObject(place);
    await admin(http().patch(`${T}/shipment`)).send({ cost: 350, trackingNumber: 'TRK1' }).expect(200);
    await admin(http().patch(`${T}/notes`)).send({ notes: 'internal' }).expect(200);
    const refunded = await admin(http().post(`${T}/refunds`)).send({ amount: 1000, supplierRefund: 500, note: 'damaged' }).expect(201);
    expect(refunded.body.data.refundedAmount).toBe(1000);

    const payUrl = `${A}/finance/supplier-payments/${ok.id}/${ok.supplier}`;
    const payables = await admin(http().get(`${A}/finance/supplier-payments?supplierId=${ok.supplier}`)).expect(200);
    expect(payables.body.meta.pending.count).toBeGreaterThan(0);
    await admin(http().post(payUrl)).send({ reference: 'CLIQ-1', note: 'paid' }).expect(201);
    await admin(http().delete(payUrl)).expect(200);
    await admin(http().post(payUrl)).send({}).expect(201);
    await admin(http().get(`${A}/finance/supplier-payments?status=SETTLED`)).expect(200);

    const attemptId = (await admin(http().get(T)).expect(200)).body.data.deliveryAttempts[0].id;
    const settleUrl = `${A}/finance/delivery-settlements/${ok.id}/${attemptId}`;
    await admin(http().post(settleUrl)).send({ note: 'cash' }).expect(201);
    await admin(http().delete(settleUrl)).expect(200);
    await admin(http().post(settleUrl)).send({}).expect(201);
    await admin(http().delete(settleUrl)).expect(200);

    await deliver('DELIVERY_FAILED');
    const shipments = await admin(http().get(`${A}/finance/delivery-settlements?companyId=${companyId}`)).expect(200);
    expect(shipments.body.data.map((r: { direction: string }) => r.direction).sort((a: string, b: string) => a.localeCompare(b))).toEqual(['PAY', 'RECEIVE']);
    const net = await admin(http().post(`${A}/finance/delivery-companies/${companyId}/net-settlement`)).send({ note: 'monthly' }).expect(201);
    expect(net.body.data).toMatchObject({ shipments: 1, failedAttempts: 1 });
    await admin(http().get(`${A}/finance/delivery-settlements?direction=PAY&status=SETTLED`)).expect(200);

    const report = await admin(http().get(`${A}/finance/report?bucket=week`)).expect(200);
    expect(report.body.data.deliveredOrders).toBeGreaterThan(0);
    await admin(http().get(`${A}/finance/report`)).expect(200);
    await admin(http().get(`${A}/dashboard/cards`)).expect(200);
    const charts = await admin(http().get(`${A}/dashboard/charts?top=3`)).expect(200);
    expect(charts.body.data.ordersByStatus.length).toBeGreaterThan(0);
  });

  it('two different customers confirm the last item at once: exactly one wins and stock never goes below zero', async () => {
    const p = await product({ variants: [{ quantity: 1 }] });
    const buyNow = { productId: p.id, variantId: p.variants[0]!.id, quantity: 1 };
    const attempts = Array.from({ length: 6 }, (_, i) => (i % 2 === 0 ? buy(alice, `last-a-${i}`, { buyNow }) : buy(bob, `last-b-${i}`, { addressId: bobAddress, buyNow })));
    const results = await Promise.all(attempts);
    const statuses = results.map((r) => r.status);
    expect(statuses.filter((s) => s === 201)).toHaveLength(1);
    expect(statuses.filter((s) => s === 409)).toHaveLength(5);
    for (const loser of results.filter((r) => r.status === 409)) expect(['INSUFFICIENT_STOCK', 'PRODUCT_UNAVAILABLE']).toContain(loser.body.error.code);
    expect(await stockOf(p.id)).toBe(0);
    expect(await db.collection('orders').countDocuments({ 'items.productId': p.id })).toBe(1);
  });

  describe('search index follows every stock change', () => {
    const indexed = async (id: string) => (await app.get(SearchEngine).exportAll()).find((d) => d.id === id)?.in_stock;
    const settle = async (id: string, expected: boolean) => expect(await waitFor(async () => (await indexed(id)) === expected)).toBe(true);
    const T = (id: string) => `${A}/orders/${id}`;

    async function lastUnit() {
      const p = await product({ variants: [{ quantity: 1 }] });
      await settle(p.id, true);
      const res = await buy(alice, `idx-${Math.random()}`, { buyNow: { productId: p.id, variantId: p.variants[0]!.id, quantity: 1 } }).expect(201);
      await settle(p.id, false);
      return { p, id: res.body.data.id as string };
    }

    it('confirm, then cancel', async () => {
      const { p, id } = await lastUnit();
      await as(alice, http().post(`${C}/orders/${id}/cancel`)).expect(201);
      await settle(p.id, true);
    });

    it('reject', async () => {
      const { p, id } = await lastUnit();
      await admin(http().post(`${T(id)}/transition`)).send({ to: 'REJECTED', reason: 'x' }).expect(201);
      await settle(p.id, true);
    });

    it('return with restock', async () => {
      const { p, id } = await lastUnit();
      const companyId = (await db.collection('delivery_companies').insertOne({ name: 'Fast', isActive: true })).insertedId.toString();
      await admin(http().post(`${T(id)}/transition`)).send({ to: 'CONFIRMED' }).expect(201);
      await admin(http().post(`${T(id)}/transition`)).send({ to: 'SUPPLIER_ASSIGNED' }).expect(201);
      const supplier = (await admin(http().get(T(id))).expect(200)).body.data.suppliers[0].supplierId;
      for (const status of ['ACCEPTED', 'PREPARING', 'READY']) await admin(http().patch(`${T(id)}/suppliers/${supplier}`)).send({ status }).expect(200);
      await admin(http().post(`${T(id)}/transition`)).send({ to: 'DELIVERY_ASSIGNED', companyId, cost: 100 }).expect(201);
      await admin(http().post(`${T(id)}/transition`)).send({ to: 'SHIPPED' }).expect(201);
      await admin(http().post(`${T(id)}/transition`)).send({ to: 'ON_DELIVERY', personName: 'A', personPhone: '1' }).expect(201);
      await admin(http().post(`${T(id)}/transition`)).send({ to: 'DELIVERED' }).expect(201);
      await admin(http().post(`${T(id)}/transition`)).send({ to: 'RETURNED', restock: true }).expect(201);
      await settle(p.id, true);
      // A correction takes the unit back out.
      await admin(http().post(`${T(id)}/correct-status`)).send({ reason: 'returned by mistake' }).expect(201);
      await settle(p.id, false);
    });

    it('supplier switch moves the index state of both products, and its correction puts them back', async () => {
      const { p, id } = await lastUnit();
      const replacement = await product({ variants: [{ quantity: 1 }] });
      await settle(replacement.id, true);
      await admin(http().post(`${T(id)}/transition`)).send({ to: 'CONFIRMED' }).expect(201);
      await admin(http().post(`${T(id)}/transition`)).send({ to: 'SUPPLIER_ASSIGNED' }).expect(201);
      const itemId = (await admin(http().get(T(id))).expect(200)).body.data.items[0].id;
      await admin(http().post(`${T(id)}/switch-supplier`)).send({ items: [{ itemId, productId: replacement.id, variantId: replacement.variants[0]!.id }] }).expect(201);
      await settle(p.id, true);
      await settle(replacement.id, false);
      await admin(http().post(`${T(id)}/correct-status`)).send({ reason: 'wrong supplier switch' }).expect(201);
      await settle(p.id, false);
      await settle(replacement.id, true);
    });
  });

  describe('failed background events', () => {
    it('email the admin once per window and can be retried safely', async () => {
      const { order } = await placeOrder(1);
      expect(await waitFor(async () => (await db.collection('outbox_events').countDocuments({ aggregateId: order.id, status: 'processed' })) >= 1)).toBe(true);
      await admin(http().post(`${A}/orders/${order.id}/transition`)).send({ to: 'CONFIRMED' }).expect(201);
      const event = await waitForEvent(order.id, 'order.status_changed');
      await waitFor(async () => (await db.collection('outbox_events').findOne({ _id: event }))?.status === 'processed');

      await db.collection('outbox_events').updateOne({ _id: event }, { $set: { status: 'dispatched' } });
      // Simulate the last retry failing: the worker handler marks it failed and alerts.
      const mailer = app.get(Mailer) as unknown as { sent: { subject: string; text: string }[] };
      const before = mailer.sent.length;
      const processor = app.get(OrderProcessor);
      const job = { name: 'order.status_changed', data: { eventId: event.toString(), orderId: order.id }, attemptsMade: 6, opts: { attempts: 6 } };
      await processor.onFailed(job as never, new Error('smtp down'));
      await processor.onFailed(job as never, new Error('smtp down'));
      expect(mailer.sent.slice(before).filter((m) => m.subject.includes('orders jobs are failing'))).toHaveLength(1);
      expect((await db.collection('outbox_events').findOne({ _id: event }))).toMatchObject({ status: 'failed', lastError: 'smtp down' });

      const listed = await admin(http().get(`${A}/outbox/failed`)).expect(200);
      expect(listed.body.data.map((e: { id: string }) => e.id)).toContain(event.toString());
      await http().get(`${A}/outbox/failed`).expect(401);

      const retried = await admin(http().post(`${A}/outbox/retry`)).send({ ids: [event.toString()] }).expect(201);
      expect(retried.body.data.retried).toBe(1);
      expect(await waitFor(async () => (await db.collection('outbox_events').findOne({ _id: event }))?.status === 'processed')).toBe(true);
      const again = await admin(http().post(`${A}/outbox/retry`)).send({ ids: [event.toString()] }).expect(201);
      expect(again.body.data.retried).toBe(0);
    });
  });
});

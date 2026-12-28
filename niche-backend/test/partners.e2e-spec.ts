import type { INestApplication } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { Redis } from 'ioredis';
import type { Connection } from 'mongoose';
import sharp from 'sharp';
import request from 'supertest';
import { AdminAuthService } from '../src/admins/application/admin-auth.service.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';

const A = '/api/v1/admin';
const C = '/api/v1/customer';

describe('suppliers, delivery companies, finance and dashboard (e2e)', () => {
  let app: INestApplication;
  let db: Connection;
  let redis: Redis;
  let adminToken: string;
  let customerToken: string;
  let categoryId: string;
  let areaId: string;
  let addressId: string;
  let png: Buffer;
  const http = () => request(app.getHttpServer());
  const admin = (r: request.Test) => r.set('Authorization', `Bearer ${adminToken}`);
  const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Amman' });
  const tomorrow = () => new Date(Date.now() + 86_400_000).toLocaleDateString('en-CA', { timeZone: 'Asia/Amman' });
  const yesterday = () => new Date(Date.now() - 86_400_000).toLocaleDateString('en-CA', { timeZone: 'Asia/Amman' });
  const window = () => `from=${yesterday()}&to=${tomorrow()}`;

  const newSupplier = async (name: string) => (await admin(http().post(`${A}/suppliers`)).send({ name, phone: '+962791234567' }).expect(201)).body.data.id as string;
  const newCompany = async (name: string) => (await admin(http().post(`${A}/delivery-companies`)).send({ name }).expect(201)).body.data.id as string;

  async function product(supplierId: string, over: Record<string, unknown> = {}) {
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
      ...over,
    });
    if (res.status !== 201) throw new Error(JSON.stringify(res.body));
    return res.body.data as { id: string; variants: { id: string }[] };
  }

  async function order(p: { id: string; variants: { id: string }[] }) {
    const res = await http()
      .post(`${C}/orders`)
      .set('Authorization', `Bearer ${customerToken}`)
      .set('Idempotency-Key', `k-${Math.random()}`)
      .send({ addressId, buyNow: { productId: p.id, variantId: p.variants[0]!.id, quantity: 1 } })
      .expect(201);
    return res.body.data.id as string;
  }

  /** Moves a fresh order to ON_DELIVERY with the given company and attempt cost. */
  async function toOnDelivery(id: string, companyId: string, cost: number) {
    const T = `${A}/orders/${id}`;
    await admin(http().post(`${T}/transition`)).send({ to: 'CONFIRMED' }).expect(201);
    await admin(http().post(`${T}/transition`)).send({ to: 'SUPPLIER_ASSIGNED' }).expect(201);
    const supplier = (await admin(http().get(T)).expect(200)).body.data.suppliers[0].supplierId;
    for (const status of ['ACCEPTED', 'PREPARING', 'READY']) await admin(http().patch(`${T}/suppliers/${supplier}`)).send({ status }).expect(200);
    await admin(http().post(`${T}/transition`)).send({ to: 'DELIVERY_ASSIGNED', companyId, cost }).expect(201);
    await admin(http().post(`${T}/transition`)).send({ to: 'SHIPPED' }).expect(201);
    await admin(http().post(`${T}/transition`)).send({ to: 'ON_DELIVERY', personName: 'Sami', personPhone: '0791' }).expect(201);
    return T;
  }

  beforeAll(async () => {
    redis = new Redis(process.env.REDIS_URL!);
    await redis.flushdb();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ bodyParser: false });
    configureApp(app);
    await app.init();
    db = app.get<Connection>(getConnectionToken());
    for (const name of ['admins', 'customers', 'addresses', 'refresh_tokens', 'categories', 'products', 'media', 'suppliers', 'cities', 'areas', 'carts', 'settings', 'outbox_events', 'orders', 'idempotency_keys', 'notifications', 'counters', 'delivery_companies', 'supplier_payments', 'delivery_settlements']) {
      await db.collection(name).deleteMany({});
    }
    const city = await db.collection('cities').insertOne({ name: { ar: 'عمّان', en: 'Amman' }, isActive: true });
    const area = await db.collection('areas').insertOne({ cityId: city.insertedId, name: { ar: 'عبدون', en: 'Abdoun' }, deliveryFee: 200, isActive: true });
    areaId = area.insertedId.toString();
    await app.get(AdminAuthService).ensureAdmin('boss@example.test', 'a-long-password-1', 'Boss');
    adminToken = (await http().post(`${A}/auth/login`).send({ email: 'boss@example.test', password: 'a-long-password-1' }).expect(200)).body.data.accessToken;
    categoryId = (await admin(http().post(`${A}/categories`)).send({ name: { ar: 'محافظ', en: 'Wallets' }, description: { ar: 'و', en: 'w' } }).expect(201)).body.data.id;
    png = await sharp({ create: { width: 400, height: 400, channels: 3, background: '#336699' } }).png().toBuffer();
    const phone = '0791111111';
    await http().post(`${C}/auth/otp/request`).send({ phone }).expect(200);
    const verified = await http().post(`${C}/auth/otp/verify`).send({ phone, code: '123456' }).expect(200);
    customerToken = (
      await http()
        .post(`${C}/auth/register/complete`)
        .send({ registrationToken: verified.body.data.registrationToken, firstName: 'A', lastName: 'B', address: { cityId: city.insertedId.toString(), areaId, street: 'Main' } })
        .expect(201)
    ).body.data.accessToken;
    addressId = (await http().get(`${C}/addresses`).set('Authorization', `Bearer ${customerToken}`).expect(200)).body.data[0].id;
  });

  afterAll(async () => {
    await app.close();
    await redis.quit();
  });

  describe('suppliers', () => {
    it('is admin only', async () => {
      await http().get(`${A}/suppliers`).expect(401);
      await http().get(`${A}/suppliers`).set('Authorization', `Bearer ${customerToken}`).expect(401);
    });

    it('creates, lists, searches, updates and validates', async () => {
      const id = await newSupplier('Zeta Trading');
      await admin(http().post(`${A}/suppliers`)).send({ name: 'Bad', phone: 'abc' }).expect(422);
      await admin(http().post(`${A}/suppliers`)).send({ name: 'X', unknown: 1 }).expect(422);
      const found = await admin(http().get(`${A}/suppliers?search=zeta&sort=name`)).expect(200);
      expect(found.body.data.map((s: { id: string }) => s.id)).toEqual([id]);
      expect(found.body.meta).toMatchObject({ page: 1, total: 1 });
      const patched = await admin(http().patch(`${A}/suppliers/${id}`)).send({ notes: 'slow on Fridays', isActive: false }).expect(200);
      expect(patched.body.data).toMatchObject({ notes: 'slow on Fridays', isActive: false });
      expect((await admin(http().get(`${A}/suppliers?isActive=true`)).expect(200)).body.data.map((s: { id: string }) => s.id)).not.toContain(id);
      await admin(http().get(`${A}/suppliers/not-an-id`)).expect(422);
    });

    it('refuses new products for an inactive supplier, and refuses to delete a supplier in use', async () => {
      const inactive = await newSupplier('Dormant');
      await admin(http().patch(`${A}/suppliers/${inactive}`)).send({ isActive: false }).expect(200);
      const imageId = (await admin(http().post(`${A}/media`)).attach('file', png, 'a.png').expect(201)).body.data.id;
      const res = await admin(http().post(`${A}/products`)).send({
        name: { ar: 'م', en: 'M' }, description: { ar: 'و', en: 'D' }, price: 100, categoryId, supplierId: inactive, supplierCost: 10,
        seo: { title: { ar: 'ع', en: 'T' }, description: { ar: 'و', en: 'D' }, keywords: { ar: [], en: [] } }, mediaIds: [imageId], variants: [{ quantity: 1 }], status: 'draft',
      });
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('CATALOG_REFERENCE_INVALID');

      const used = await newSupplier('Used');
      const p = await product(used);
      const blocked = await admin(http().delete(`${A}/suppliers/${used}`)).expect(409);
      expect(blocked.body.error.code).toBe('RESOURCE_IN_USE');
      const products = await admin(http().get(`${A}/suppliers/${used}/products`)).expect(200);
      expect(products.body.data).toMatchObject([{ id: p.id, price: 10000, supplierCost: 4000, stock: 5 }]);

      const empty = await newSupplier('Empty');
      await admin(http().delete(`${A}/suppliers/${empty}`)).expect(200);
      await admin(http().get(`${A}/suppliers/${empty}`)).expect(404);
    });
  });

  describe('delivery companies', () => {
    it('manages cost per area and protects companies with deliveries', async () => {
      const id = await newCompany('Swift');
      expect((await admin(http().get(`${A}/delivery-companies`)).expect(200)).body.data.map((c: { id: string }) => c.id)).toContain(id);
      const set = await admin(http().put(`${A}/delivery-companies/${id}/zone-costs/${areaId}`)).send({ cost: 150 }).expect(200);
      expect(set.body.data.zoneCosts).toEqual([{ areaId, cost: 150 }]);
      const again = await admin(http().put(`${A}/delivery-companies/${id}/zone-costs/${areaId}`)).send({ cost: 175 }).expect(200);
      expect(again.body.data.zoneCosts).toEqual([{ areaId, cost: 175 }]);
      const bad = await admin(http().put(`${A}/delivery-companies/${id}/zone-costs/6a0000000000000000000000`)).send({ cost: 1 }).expect(422);
      expect(bad.body.error.code).toBe('CATALOG_REFERENCE_INVALID');
      await admin(http().put(`${A}/delivery-companies/${id}/zone-costs/${areaId}`)).send({ cost: -1 }).expect(422);
      expect((await admin(http().delete(`${A}/delivery-companies/${id}/zone-costs/${areaId}`)).expect(200)).body.data.zoneCosts).toEqual([]);
      await admin(http().patch(`${A}/delivery-companies/${id}`)).send({ isActive: false }).expect(200);
      await admin(http().delete(`${A}/delivery-companies/${id}`)).expect(200);
    });
  });

  describe('finance and dashboard', () => {
    it('follows an order from delivery through profit, payments and settlements', async () => {
      const supplierId = await newSupplier('Acme');
      const companyId = await newCompany('Fast');
      const id = await order(await product(supplierId));
      const T = await toOnDelivery(id, companyId, 100);

      // Nothing counts before delivery.
      let report = (await admin(http().get(`${A}/finance/report?${window()}`)).expect(200)).body.data;
      expect(report.totals.netSales).toBe(0);
      expect((await admin(http().get(`${A}/finance/supplier-payments`)).expect(200)).body.data).toEqual([]);
      const early = await admin(http().post(`${A}/finance/supplier-payments/${id}/${supplierId}`)).send({}).expect(422);
      expect(early.body.error.code).toBe('FINANCE_NOT_SETTLEABLE');

      await admin(http().post(`${T}/transition`)).send({ to: 'DELIVERED' }).expect(201);

      report = (await admin(http().get(`${A}/finance/report?${window()}`)).expect(200)).body.data;
      // net 100.00 - cost 40.00 + (fee 2.00 - delivery 1.00) = 61.00
      expect(report.totals).toMatchObject({ gross: 10000, discounts: 0, netSales: 10000, supplierCost: 4000, shippingRevenue: 200, deliveryCost: 100, refunds: 0, profit: 6100 });
      expect(report.deliveredOrders).toBe(1);
      // the window covers yesterday, today and tomorrow; empty days are reported as zero
      expect(report.series.map((s: { date: string }) => s.date)).toEqual([yesterday(), today(), tomorrow()]);
      expect(report.series.map((s: { profit: number }) => s.profit)).toEqual([0, 6100, 0]);
      expect(report.pendingSupplierPayments).toEqual({ count: 1, amount: 4000 });
      expect(report.pendingDeliverySettlements).toMatchObject({ count: 1, amount: 10100, payable: 0, net: 10100 });

      // Supplier payment per (order, supplier)
      const payables = await admin(http().get(`${A}/finance/supplier-payments?supplierId=${supplierId}&status=PENDING`)).expect(200);
      expect(payables.body.data).toMatchObject([{ orderId: id, supplierId, amountDue: 4000, status: 'PENDING' }]);
      expect(payables.body.meta.pending).toEqual({ count: 1, amount: 4000 });
      const paid = await admin(http().post(`${A}/finance/supplier-payments/${id}/${supplierId}`)).send({ reference: 'CLIQ-77' }).expect(201);
      expect(paid.body.data).toMatchObject({ status: 'SETTLED', paidAmount: 4000, reference: 'CLIQ-77' });
      expect((await admin(http().post(`${A}/finance/supplier-payments/${id}/${supplierId}`)).send({}).expect(409)).body.error.code).toBe('FINANCE_ALREADY_SETTLED');
      const supplier = (await admin(http().get(`${A}/suppliers/${supplierId}`)).expect(200)).body.data;
      expect(supplier).toMatchObject({ outstanding: { orders: 0, amount: 0 }, paid: { orders: 1, amount: 4000 }, performance: { orders: 1, delivered: 1, problemOrders: 0, problemRate: 0 } });
      const history = await admin(http().get(`${A}/suppliers/${supplierId}/payments?status=SETTLED`)).expect(200);
      expect(history.body.data).toHaveLength(1);

      // Delivery settlement per shipment
      const settlements = await admin(http().get(`${A}/delivery-companies/${companyId}/settlements`)).expect(200);
      expect(settlements.body.data).toMatchObject([{ orderId: id, expected: 10100, status: 'PENDING' }]);
      const attemptId = settlements.body.data[0].attemptId;
      await admin(http().post(`${A}/finance/delivery-settlements/${id}/${attemptId}`)).send({}).expect(201);
      expect((await admin(http().get(`${A}/finance/delivery-settlements?status=PENDING`)).expect(200)).body.data).toEqual([]);
      await admin(http().delete(`${A}/finance/delivery-settlements/${id}/${attemptId}`)).expect(200);
      expect((await admin(http().get(`${A}/finance/delivery-settlements?status=PENDING`)).expect(200)).body.data).toHaveLength(1);
      await admin(http().delete(`${A}/finance/supplier-payments/${id}/${supplierId}`)).expect(200);
      await admin(http().delete(`${A}/finance/supplier-payments/${id}/${supplierId}`)).expect(404);

      await admin(http().get(`${A}/finance/report?from=${tomorrow()}&to=${yesterday()}`)).expect(422);
      await admin(http().get(`${A}/finance/report?from=nope`)).expect(422);
    });

    it('counts a failed delivery as a loss and keeps the two kinds of returns apart', async () => {
      const before = (await admin(http().get(`${A}/finance/report?${window()}`)).expect(200)).body.data;
      const supplierId = await newSupplier('Beta');
      const companyId = await newCompany('Slow');

      // Never delivered: attempt cost 3.00 is a loss, and the order is returned because delivery failed.
      const failed = await toOnDelivery(await order(await product(supplierId)), companyId, 300);
      await admin(http().post(`${failed}/transition`)).send({ to: 'DELIVERY_FAILED' }).expect(201);
      await admin(http().post(`${failed}/transition`)).send({ to: 'RETURNED' }).expect(201);

      // Delivered, then returned and refunded in full: still counted, refund subtracted.
      const returned = await toOnDelivery(await order(await product(supplierId)), companyId, 100);
      await admin(http().post(`${returned}/transition`)).send({ to: 'DELIVERED' }).expect(201);
      await admin(http().post(`${returned}/transition`)).send({ to: 'RETURNED' }).expect(201);
      await admin(http().post(`${returned}/refunds`)).send({ amount: 10200, supplierRefund: 1000 }).expect(201);

      const after = (await admin(http().get(`${A}/finance/report?${window()}`)).expect(200)).body.data;
      // The failed attempt collected no cash: the store owes the company its cost, shown in the company balance.
      const company = (await admin(http().get(`${A}/delivery-companies/${companyId}`)).expect(200)).body.data;
      expect(company.balance).toMatchObject({ payable: 300, payableCount: 1 });
      const charges = await admin(http().get(`${A}/finance/delivery-settlements?companyId=${companyId}&direction=PAY`)).expect(200);
      expect(charges.body.data).toMatchObject([{ direction: 'PAY', expected: 300, status: 'PENDING' }]);

      // Netting settles the failed-attempt charge and the delivered shipment together, and never changes profit.
      const net = await admin(http().post(`${A}/finance/delivery-companies/${companyId}/net-settlement`)).send({ note: 'weekly' }).expect(201);
      expect(net.body.data).toMatchObject({ shipments: 1, failedAttempts: 1, paid: 300, received: 10100, net: 9800 });
      expect((await admin(http().get(`${A}/delivery-companies/${companyId}`)).expect(200)).body.data.balance).toMatchObject({ count: 0, payable: 0, net: 0 });
      const settled = (await admin(http().get(`${A}/finance/report?${window()}`)).expect(200)).body.data;
      expect(settled.totals.profit).toBe(after.totals.profit);
      expect(settled.deliverySettlementsPaid).toBeGreaterThanOrEqual(300);
      expect(after.totals.failedDeliveryLoss - before.totals.failedDeliveryLoss).toBe(300);
      expect(after.deliveredOrders - before.deliveredOrders).toBe(1);
      expect(after.returns.deliveryFailed.orders - before.returns.deliveryFailed.orders).toBe(1);
      expect(after.returns.afterDelivery.orders - before.returns.afterDelivery.orders).toBe(1);
      expect(after.returns.afterDelivery.refunded - before.returns.afterDelivery.refunded).toBe(10200);
      // returned order: 100.00 - 102.00 refund - 40.00 + 10.00 supplier refund + (2.00 - 1.00) = -31.00; failed attempt: -3.00
      expect(after.totals.profit - before.totals.profit).toBe(-3100 - 300);
    });

    it('serves every dashboard card and chart', async () => {
      const cards = (await admin(http().get(`${A}/dashboard/cards?${window()}`)).expect(200)).body.data;
      expect(cards.revenue).toBeGreaterThan(0);
      expect(cards.netProfit).toBeTypeOf('number');
      expect(Object.keys(cards.orders).sort((a, b) => a.localeCompare(b))).toEqual(
        ['cancelled', 'confirmed', 'delivered', 'deliveryFailed', 'inDelivery', 'pending', 'preparing', 'refunded', 'returned', 'total'].sort((a, b) => a.localeCompare(b)),
      );
      const { total, ...groups } = cards.orders as Record<string, number>;
      expect(Object.values(groups).reduce((a, b) => a + b, 0)).toBe(total);
      expect(cards.orders.returned).toBeGreaterThanOrEqual(2);
      expect(cards.pendingSupplierPayments).toMatchObject({ count: expect.any(Number), amount: expect.any(Number) });
      expect(cards.pendingDeliverySettlements).toMatchObject({ count: expect.any(Number), amount: expect.any(Number) });

      const charts = (await admin(http().get(`${A}/dashboard/charts?${window()}&bucket=week&top=1`)).expect(200)).body.data;
      expect(Object.keys(charts).sort((a, b) => a.localeCompare(b))).toEqual(
        ['bucket', 'ordersByStatus', 'ordersOverTime', 'profitVsSupplierCost', 'revenueOverTime', 'salesByCategory', 'salesByProduct', 'timeZone'].sort((a, b) => a.localeCompare(b)),
      );
      expect(charts.timeZone).toBe('Asia/Amman');
      expect(charts.salesByProduct).toHaveLength(1);
      expect(charts.salesByCategory[0]).toMatchObject({ categoryId, name: { en: 'Wallets' } });
      expect(charts.ordersByStatus.find((s: { status: string }) => s.status === 'RETURNED').count).toBeGreaterThanOrEqual(2);
      expect(charts.profitVsSupplierCost[0]).toHaveProperty('supplierCost');
      await admin(http().get(`${A}/dashboard/charts?bucket=year`)).expect(422);
      await http().get(`${A}/dashboard/cards`).expect(401);
    });
  });
});

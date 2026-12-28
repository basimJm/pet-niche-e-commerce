import type { INestApplication } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { Redis } from 'ioredis';
import { Types, type Connection } from 'mongoose';
import sharp from 'sharp';
import request from 'supertest';
import { AdminAuthService } from '../src/admins/application/admin-auth.service.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';

const A = '/api/v1/admin';
const C = '/api/v1/customer';
const PRIVATE = ['supplierCost', 'supplierId', 'supplier', 'notes'];

describe('cart and wishlist (e2e)', () => {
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
    for (const name of ['admins', 'customers', 'addresses', 'refresh_tokens', 'categories', 'products', 'media', 'suppliers', 'cities', 'areas', 'carts', 'wishlist_items', 'settings', 'outbox_events']) {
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
  });

  afterAll(async () => {
    await app.close();
    await redis.quit();
  });

  describe('cart', () => {
    it('requires authentication', async () => {
      await http().get(`${C}/cart`).expect(401);
    });

    it('adds, merges, sets and removes lines with totals from the database', async () => {
      const p = await product({ discount: { type: 'fixed', value: 2000 } });
      const v = p.variants[0]!.id;
      const added = await as(alice, http().post(`${C}/cart/items`)).send({ productId: p.id, variantId: v, quantity: 1 }).expect(201);
      expect(added.body.data.items[0]).toMatchObject({ quantity: 1, unitPrice: 10000, salePrice: 8000, lineTotal: 8000, issue: null });
      const merged = await as(alice, http().post(`${C}/cart/items`)).send({ productId: p.id, variantId: v, quantity: 2 }).expect(201);
      expect(merged.body.data.items).toHaveLength(1);
      expect(merged.body.data).toMatchObject({ itemCount: 3, subtotal: 24000, checkoutReady: true });
      const set = await as(alice, http().patch(`${C}/cart/items/${v}`)).send({ quantity: 4 }).expect(200);
      expect(set.body.data.subtotal).toBe(32000);

      // A price change is visible on the next read, no stale copy in the cart.
      await admin(http().patch(`${A}/products/${p.id}`)).send({ price: 20000 }).expect(200);
      const reread = await as(alice, http().get(`${C}/cart`)).expect(200);
      expect(reread.body.data.items[0].salePrice).toBe(18000);

      const removed = await as(alice, http().delete(`${C}/cart/items/${v}`)).expect(200);
      expect(removed.body.data.items).toEqual([]);
      await as(alice, http().delete(`${C}/cart/items/${v}`)).expect(404);
    });

    it('enforces stock, the per-item limit and the variant/product match', async () => {
      const p = await product({ variants: [{ quantity: 3 }] });
      const other = await product({});
      const v = p.variants[0]!.id;
      const stock = await as(alice, http().post(`${C}/cart/items`)).send({ productId: p.id, variantId: v, quantity: 4 }).expect(409);
      expect(stock.body.error.code).toBe('INSUFFICIENT_STOCK');
      const wrong = await as(alice, http().post(`${C}/cart/items`)).send({ productId: p.id, variantId: other.variants[0]!.id, quantity: 1 }).expect(422);
      expect(wrong.body.error.code).toBe('CATALOG_REFERENCE_INVALID');
      await admin(http().patch(`${A}/settings/cart.maxItemQuantity`)).send({ value: 2 }).expect(200);
      const limit = await as(alice, http().post(`${C}/cart/items`)).send({ productId: p.id, variantId: v, quantity: 3 }).expect(422);
      expect(limit.body.error.code).toBe('CART_QUANTITY_LIMIT');
      await admin(http().patch(`${A}/settings/cart.maxItemQuantity`)).send({ value: 10 }).expect(200);
      expect((await admin(http().get(`${A}/settings`)).expect(200)).body.data.find((s: { key: string }) => s.key === 'cart.maxItemQuantity').value).toBe(10);
    });

    it('refuses unpublished or sold-out products and flags lines that became unavailable', async () => {
      const draft = await product({ status: 'draft' });
      await as(alice, http().post(`${C}/cart/items`)).send({ productId: draft.id, variantId: draft.variants[0]!.id, quantity: 1 }).expect(404);
      const p = await product({ variants: [{ quantity: 2 }] });
      const v = p.variants[0]!.id;
      await as(alice, http().post(`${C}/cart/items`)).send({ productId: p.id, variantId: v, quantity: 2 }).expect(201);
      await db.collection('products').updateOne({ _id: new Types.ObjectId(p.id) }, { $set: { 'variants.0.quantity': 1 } });
      const low = await as(alice, http().get(`${C}/cart`)).expect(200);
      const line = low.body.data.items.find((i: { variantId: string }) => i.variantId === v);
      expect(line.issue).toBe('insufficient_stock');
      expect(low.body.data.checkoutReady).toBe(false);
      await admin(http().patch(`${A}/products/${p.id}/status`)).send({ status: 'archived' }).expect(200);
      const gone = await as(alice, http().get(`${C}/cart`)).expect(200);
      expect(gone.body.data.items.find((i: { variantId: string }) => i.variantId === v)).toBeUndefined();
      const blocked = await as(alice, http().post(`${C}/cart/items`)).send({ productId: p.id, variantId: v, quantity: 1 });
      expect(blocked.status).toBe(404);
    });

    it('reports the minimum order value', async () => {
      await db.collection('carts').deleteMany({});
      const p = await product({ price: 5000 });
      await admin(http().patch(`${A}/settings/order.minOrderValue`)).send({ value: 10000 }).expect(200);
      const res = await as(alice, http().post(`${C}/cart/items`)).send({ productId: p.id, variantId: p.variants[0]!.id, quantity: 1 }).expect(201);
      expect(res.body.data).toMatchObject({ minOrderValue: 10000, meetsMinimumOrder: false, checkoutReady: false });
      await admin(http().patch(`${A}/settings/order.minOrderValue`)).send({ value: 0 }).expect(200);
    });

    it('survives parallel adds of the same variant without duplicate lines', async () => {
      await db.collection('carts').deleteMany({});
      const p = await product({});
      const body = { productId: p.id, variantId: p.variants[0]!.id, quantity: 1 };
      await Promise.all([1, 2, 3].map(() => as(alice, http().post(`${C}/cart/items`)).send(body)));
      const cart = await as(alice, http().get(`${C}/cart`)).expect(200);
      expect(cart.body.data.items).toHaveLength(1);
    });

    it('keeps carts private and never leaks supplier data or stock counts', async () => {
      await db.collection('carts').deleteMany({});
      const p = await product({});
      const v = p.variants[0]!.id;
      const res = await as(alice, http().post(`${C}/cart/items`)).send({ productId: p.id, variantId: v, quantity: 1 }).expect(201);
      const text = JSON.stringify(res.body);
      for (const key of PRIVATE) expect(text).not.toContain(key);
      expect(text).not.toContain('"quantity":5');
      expect((await as(bob, http().get(`${C}/cart`)).expect(200)).body.data.items).toEqual([]);
      await as(bob, http().delete(`${C}/cart/items/${v}`)).expect(404);
      expect((await as(alice, http().get(`${C}/cart`)).expect(200)).body.data.items).toHaveLength(1);
      await as(alice, http().delete(`${C}/cart`)).expect(200);
      expect((await as(alice, http().get(`${C}/cart`)).expect(200)).body.data.items).toEqual([]);
    });
  });

  describe('wishlist', () => {
    it('saves idempotently, lists newest first with pagination, and removes', async () => {
      const first = await product({ name: { ar: 'أول', en: 'First' } });
      const second = await product({ name: { ar: 'ثاني', en: 'Second' } });
      await as(alice, http().post(`${C}/wishlist`)).send({ productId: first.id }).expect(200);
      await as(alice, http().post(`${C}/wishlist`)).send({ productId: first.id }).expect(200);
      await as(alice, http().post(`${C}/wishlist`)).send({ productId: second.id }).expect(200);
      const list = await as(alice, http().get(`${C}/wishlist`)).expect(200);
      expect(list.body.data.map((p: { name: { en: string } }) => p.name.en)).toEqual(['Second', 'First']);
      expect(list.body.meta.total).toBe(2);
      const paged = await as(alice, http().get(`${C}/wishlist`).query({ limit: 1, page: 2 })).expect(200);
      expect(paged.body.data).toHaveLength(1);
      expect(paged.body.data[0].name.en).toBe('First');
      const text = JSON.stringify(list.body);
      for (const key of PRIVATE) expect(text).not.toContain(key);

      expect((await as(bob, http().get(`${C}/wishlist`)).expect(200)).body.data).toEqual([]);
      await as(bob, http().delete(`${C}/wishlist/${first.id}`)).expect(404);
      await as(alice, http().delete(`${C}/wishlist/${first.id}`)).expect(200);
      await as(alice, http().delete(`${C}/wishlist/${first.id}`)).expect(404);
    });

    it('rejects unpublished products and hides ones that stop being published', async () => {
      const p = await product({ name: { ar: 'مخفي', en: 'Hidden Later' } });
      await as(alice, http().post(`${C}/wishlist`)).send({ productId: p.id }).expect(200);
      await admin(http().patch(`${A}/products/${p.id}/status`)).send({ status: 'archived' }).expect(200);
      const list = await as(alice, http().get(`${C}/wishlist`)).expect(200);
      expect(list.body.data.map((x: { name: { en: string } }) => x.name.en)).not.toContain('Hidden Later');
      await as(alice, http().post(`${C}/wishlist`)).send({ productId: p.id }).expect(404);
      await as(alice, http().post(`${C}/wishlist`)).send({ productId: 'nope' }).expect(422);
      await http().get(`${C}/wishlist`).expect(401);
    });
  });

  describe('home lists', () => {
    const order = (customerId: string, productId: string, quantity: number, deliveredAt: Date | null) =>
      db.collection('orders').insertOne({ orderNumber: new Types.ObjectId().toString(), customerId, deliveredAt, items: [{ productId, quantity }] });
    const names = (res: request.Response) => res.body.data.map((p: { name: { en: string } }) => p.name.en);

    it('ranks best sellers by delivered units inside the admin-set window', async () => {
      await db.collection('orders').deleteMany({});
      const a = await product({ name: { ar: 'أ', en: 'Seller A' } });
      const b = await product({ name: { ar: 'ب', en: 'Seller B' } });
      const old = await product({ name: { ar: 'ج', en: 'Seller Old' } });
      const undelivered = await product({ name: { ar: 'د', en: 'Seller Undelivered' } });
      const now = Date.now();
      await order('c1', a.id, 2, new Date(now - 86_400_000));
      await order('c2', b.id, 5, new Date(now - 2 * 86_400_000));
      await order('c3', old.id, 50, new Date(now - 40 * 86_400_000));
      await order('c4', undelivered.id, 50, null);

      const res = await http().get(`${C}/products/best-sellers`).expect(200);
      expect(names(res)).toEqual(['Seller B', 'Seller A']);
      expect(JSON.stringify(res.body)).not.toContain('supplierCost');

      await admin(http().patch(`${A}/settings/catalog.bestSellersWindowDays`)).send({ value: 60 }).expect(200);
      expect(names(await http().get(`${C}/products/best-sellers`).expect(200))).toEqual(['Seller Old', 'Seller B', 'Seller A']);
      await admin(http().patch(`${A}/settings/catalog.bestSellersWindowDays`)).send({ value: 30 }).expect(200);

      await admin(http().patch(`${A}/products/${b.id}/status`)).send({ status: 'archived' }).expect(200);
      expect(names(await http().get(`${C}/products/best-sellers`).expect(200))).toEqual(['Seller A']);
    });

    it('gives guests flagged products and signed-in customers category-based extras', async () => {
      const toys = (await admin(http().post(`${A}/categories`)).send({ name: { ar: 'ألعاب', en: 'Toys' }, description: { ar: 'و', en: 'w' } }).expect(201)).body.data.id;
      expect((await http().get(`${C}/categories/${toys}`).expect(200)).body.data).toMatchObject({ id: toys });
      const flagged = await product({ name: { ar: 'م', en: 'Flagged' }, isRecommended: true });
      const saved = await product({ name: { ar: 'ح', en: 'Saved Toy' }, categoryId: toys });
      await product({ name: { ar: 'ن', en: 'Other Toy' }, categoryId: toys });
      await product({ name: { ar: 'ك', en: 'Unrelated' } });
      const guest = await http().get(`${C}/products/recommended`).expect(200);
      expect(names(guest)).toEqual(['Flagged']);
      expect(names(await as(bob, http().get(`${C}/products/recommended`)).expect(200))).toEqual(['Flagged']);

      await as(bob, http().post(`${C}/wishlist`)).send({ productId: saved.id }).expect(200);
      const signed = await as(bob, http().get(`${C}/products/recommended`)).expect(200);
      expect(names(signed)).toEqual(['Flagged', 'Other Toy', 'Saved Toy']);
      expect(signed.body.data[0].id).toBe(flagged.id);
      expect(JSON.stringify(signed.body)).not.toContain('supplierCost');
      expect(names(await http().get(`${C}/products/recommended`).set('Authorization', 'Bearer bad').expect(200))).toEqual(['Flagged']);
    });
  });
});

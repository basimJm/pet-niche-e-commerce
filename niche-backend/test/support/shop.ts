import type { INestApplication } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { Redis } from 'ioredis';
import { Types, type Connection } from 'mongoose';
import sharp from 'sharp';
import request from 'supertest';
import { AdminAuthService } from '../../src/admins/application/admin-auth.service.js';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/configure-app.js';

export const A = '/api/v1/admin';
export const C = '/api/v1/customer';

const COLLECTIONS = ['admins', 'customers', 'addresses', 'refresh_tokens', 'categories', 'products', 'media', 'suppliers', 'cities', 'areas', 'carts', 'wishlist_items', 'settings', 'outbox_events', 'orders', 'idempotency_keys', 'notifications', 'counters', 'delivery_companies', 'stock_movements'];

export interface Customer {
  token: string;
  addressId: string;
}

/** Boots the whole API against the test databases with a city, a supplier, a category, an admin and a delivery company. */
export async function bootShop(options: { override?: (builder: ReturnType<typeof Test.createTestingModule>) => ReturnType<typeof Test.createTestingModule> } = {}) {
  const redis = new Redis(process.env.REDIS_URL!);
  await redis.flushdb();
  let builder = Test.createTestingModule({ imports: [AppModule] });
  if (options.override) builder = options.override(builder);
  const moduleRef = await builder.compile();
  const app: INestApplication = moduleRef.createNestApplication({ bodyParser: false });
  configureApp(app);
  await app.init();
  const db = app.get<Connection>(getConnectionToken());
  for (const name of COLLECTIONS) await db.collection(name).deleteMany({});

  const http = () => request(app.getHttpServer());
  let adminToken = '';
  const admin = (r: request.Test) => r.set('Authorization', `Bearer ${adminToken}`);
  const as = (token: string, r: request.Test) => r.set('Authorization', `Bearer ${token}`);

  const city = await db.collection('cities').insertOne({ name: { ar: 'عمّان', en: 'Amman' }, isActive: true });
  const area = await db.collection('areas').insertOne({ cityId: city.insertedId, name: { ar: 'عبدون', en: 'Abdoun' }, deliveryFee: 200, isActive: true });
  const cityId = city.insertedId.toString();
  const areaId = area.insertedId.toString();
  const supplierId = (await db.collection('suppliers').insertOne({ name: 'Acme' })).insertedId.toString();
  const companyId = (await db.collection('delivery_companies').insertOne({ name: 'Swift', isActive: true })).insertedId.toString();
  await app.get(AdminAuthService).ensureAdmin('boss@example.test', 'a-long-password-1', 'Boss');
  adminToken = (await http().post(`${A}/auth/login`).send({ email: 'boss@example.test', password: 'a-long-password-1' }).expect(200)).body.data.accessToken;
  const categoryId = (await admin(http().post(`${A}/categories`)).send({ name: { ar: 'محافظ', en: 'Wallets' }, description: { ar: 'و', en: 'w' } }).expect(201)).body.data.id;
  const png = await sharp({ create: { width: 400, height: 400, channels: 3, background: '#336699' } }).png().toBuffer();

  async function register(phone: string): Promise<Customer> {
    const keys = await redis.keys('rl:*');
    if (keys.length) await redis.del(...keys);
    await http().post(`${C}/auth/otp/request`).send({ phone }).expect(200);
    const verified = await http().post(`${C}/auth/otp/verify`).send({ phone, code: '123456' }).expect(200);
    const res = await http()
      .post(`${C}/auth/register/complete`)
      .send({ registrationToken: verified.body.data.registrationToken, firstName: 'A', lastName: 'B', address: { cityId, areaId, street: 'Main' } })
      .expect(201);
    const token = res.body.data.accessToken as string;
    const addressId = (await as(token, http().get(`${C}/addresses`)).expect(200)).body.data[0].id as string;
    return { token, addressId };
  }

  async function product(body: Record<string, unknown> = {}) {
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
    return res.body.data as { id: string; slug: string; variants: { id: string }[] };
  }

  /** Stored available/reserved counts of the product's first variant (or the given one). */
  async function stock(productId: string, variantId?: string) {
    const doc = (await db.collection('products').findOne({ _id: new Types.ObjectId(productId) }))!;
    const variant = (doc.variants as { _id: Types.ObjectId; quantity: number; reserved?: number }[]).find((v) => !variantId || v._id.toString() === variantId)!;
    return { available: variant.quantity, reserved: variant.reserved ?? 0 };
  }

  const buyNow = (token: string, addressId: string, key: string, p: { id: string; variants: { id: string }[] }, quantity = 1) =>
    as(token, http().post(`${C}/orders`)).set('Idempotency-Key', key).send({ addressId, buyNow: { productId: p.id, variantId: p.variants[0]!.id, quantity } });

  const transition = (orderId: string, to: string, extra: Record<string, unknown> = {}) =>
    admin(http().post(`${A}/orders/${orderId}/transition`)).send({ to, ...extra });

  /** Moves an order through the admin flow up to (and including) `until`. */
  async function advance(orderId: string, until: 'CONFIRMED' | 'SUPPLIER_ASSIGNED' | 'ON_DELIVERY' | 'DELIVERED' | 'DELIVERY_FAILED') {
    const T = `${A}/orders/${orderId}`;
    await transition(orderId, 'CONFIRMED').expect(201);
    if (until === 'CONFIRMED') return;
    await transition(orderId, 'SUPPLIER_ASSIGNED').expect(201);
    if (until === 'SUPPLIER_ASSIGNED') return;
    const supplier = (await admin(http().get(T)).expect(200)).body.data.suppliers[0].supplierId;
    for (const status of ['ACCEPTED', 'PREPARING', 'READY']) await admin(http().patch(`${T}/suppliers/${supplier}`)).send({ status }).expect(200);
    await transition(orderId, 'DELIVERY_ASSIGNED', { companyId, cost: 300 }).expect(201);
    await transition(orderId, 'SHIPPED').expect(201);
    await transition(orderId, 'ON_DELIVERY', { personName: 'A', personPhone: '1' }).expect(201);
    if (until === 'ON_DELIVERY') return;
    await transition(orderId, until, { reason: 'x' }).expect(201);
  }

  const movements = (filter: Record<string, unknown>) => db.collection('stock_movements').find(filter).sort({ at: 1, _id: 1 }).toArray();

  const waitFor = async (check: () => Promise<boolean>, tries = 40) => {
    for (let i = 0; i < tries; i++) {
      if (await check()) return true;
      await new Promise((r) => setTimeout(r, 250));
    }
    return false;
  };

  return {
    app,
    db,
    redis,
    http,
    admin,
    as,
    cityId,
    areaId,
    supplierId,
    companyId,
    categoryId,
    register,
    product,
    stock,
    buyNow,
    transition,
    advance,
    movements,
    waitFor,
    close: async () => {
      await app.close();
      await redis.quit();
    },
  };
}

export type Shop = Awaited<ReturnType<typeof bootShop>>;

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
const FORBIDDEN_KEYS = ['supplierCost', 'supplierId', 'supplier', 'suppliers', 'fulfill', 'notes', 'tags', 'blockReason', 'deliveryCost', 'profit', 'unownedSince'];

function collectKeys(value: unknown, into = new Set<string>()): Set<string> {
  if (Array.isArray(value)) value.forEach((v) => collectKeys(v, into));
  else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      into.add(k);
      collectKeys(v, into);
    }
  }
  return into;
}

describe('security (e2e)', () => {
  let app: INestApplication;
  let db: Connection;
  let redis: Redis;
  let adminToken: string;
  let tokenA: string;
  let tokenB: string;
  let orderA: string;
  let addressA: string;
  let productId: string;
  const http = () => request(app.getHttpServer());
  const admin = (r: request.Test) => r.set('Authorization', `Bearer ${adminToken}`);
  const as = (token: string, r: request.Test) => r.set('Authorization', `Bearer ${token}`);

  async function register(cityId: string, areaId: string, phone: string, firstName: string) {
    await redis.flushdb();
    await http().post(`${C}/auth/otp/request`).send({ phone }).expect(200);
    const verified = await http().post(`${C}/auth/otp/verify`).send({ phone, code: '123456' }).expect(200);
    return (
      await http().post(`${C}/auth/register/complete`).send({ registrationToken: verified.body.data.registrationToken, firstName, lastName: 'Test', address: { cityId, areaId, street: 'Main' } }).expect(201)
    ).body.data.accessToken as string;
  }

  beforeAll(async () => {
    redis = new Redis(process.env.REDIS_URL!);
    await redis.flushdb();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ bodyParser: false });
    configureApp(app);
    await app.init();
    db = app.get<Connection>(getConnectionToken());
    for (const name of ['admins', 'customers', 'addresses', 'refresh_tokens', 'categories', 'products', 'media', 'suppliers', 'cities', 'areas', 'carts', 'settings', 'outbox_events', 'orders', 'idempotency_keys', 'notifications', 'notification_broadcasts', 'counters', 'delivery_companies', 'reviews', 'banners', 'pages', 'wishlists']) {
      await db.collection(name).deleteMany({});
    }
    const city = await db.collection('cities').insertOne({ name: { ar: 'عمّان', en: 'Amman' }, isActive: true });
    const cityId = city.insertedId.toString();
    const areaId = (await db.collection('areas').insertOne({ cityId: city.insertedId, name: { ar: 'عبدون', en: 'Abdoun' }, deliveryFee: 200, isActive: true })).insertedId.toString();
    await app.get(AdminAuthService).ensureAdmin('boss@example.test', 'a-long-password-1', 'Boss');
    adminToken = (await http().post(`${A}/auth/login`).send({ email: 'boss@example.test', password: 'a-long-password-1' }).expect(200)).body.data.accessToken;
    const png = await sharp({ create: { width: 400, height: 400, channels: 3, background: '#336699' } }).png().toBuffer();
    const mediaId = (await admin(http().post(`${A}/media`)).attach('file', png, 'a.png').expect(201)).body.data.id;
    const categoryId = (await admin(http().post(`${A}/categories`)).send({ name: { ar: 'محافظ', en: 'Wallets' }, description: { ar: 'و', en: 'w' } }).expect(201)).body.data.id;
    const supplierId = (await admin(http().post(`${A}/suppliers`)).send({ name: 'Secret Supplier', phone: '+962791234567' }).expect(201)).body.data.id;
    const created = await admin(http().post(`${A}/products`)).send({
      name: { ar: 'محفظة', en: 'Wallet' }, description: { ar: 'وصف', en: 'Desc' }, price: 10000, categoryId, supplierId, supplierCost: 4000,
      seo: { title: { ar: 'ع', en: 'T' }, description: { ar: 'و', en: 'D' }, keywords: { ar: [], en: [] } }, mediaIds: [mediaId], variants: [{ quantity: 9 }], status: 'active',
    }).expect(201);
    productId = created.body.data.id;
    const variantId = created.body.data.variants[0].id;
    tokenA = await register(cityId, areaId, '0791111111', 'Layla');
    tokenB = await register(cityId, areaId, '0792222222', 'Omar');
    addressA = (await as(tokenA, http().get(`${C}/addresses`)).expect(200)).body.data[0].id;
    orderA = (
      await as(tokenA, http().post(`${C}/orders`)).set('Idempotency-Key', 'sec-1').send({ addressId: addressA, buyNow: { productId, variantId, quantity: 1 } }).expect(201)
    ).body.data.id;
    await as(tokenA, http().post(`${C}/cart/items`)).send({ productId, variantId, quantity: 1 }).expect(201);
    await as(tokenA, http().post(`${C}/wishlist`)).send({ productId }).expect(200);
    await as(tokenA, http().put(`${C}/products/${productId}/reviews/me`)).send({ rating: 5 }).expect(200);
  });

  afterAll(async () => {
    await app.close();
    await redis.quit();
  });

  it('never exposes supplier, cost or internal fields on any customer GET endpoint', async () => {
    await admin(http().patch(`${A}/orders/${orderA}/notes`)).send({ notes: 'internal-only-note' }).expect(200);
    const paths = [
      '/me', '/addresses', `/addresses/${addressA}`, '/categories', '/products', '/products/new-arrivals', `/products/${productId}`, `/products/${productId}/related`,
      `/products/${productId}/reviews`, `/products/${productId}/reviews/me`, '/reviews', '/notifications', '/orders', `/orders/${orderA}`, '/cart', '/wishlist', '/search?q=wallet', '/search/suggestions?q=wal', '/banners', '/pages',
    ];
    for (const path of paths) {
      const res = await as(tokenA, http().get(`${C}${path}`));
      expect(res.status, path).toBe(200);
      const found = [...collectKeys(res.body)].filter((k) => FORBIDDEN_KEYS.includes(k));
      expect(found, `${path} leaked ${found.join(',')}`).toEqual([]);
      for (const secret of ['Secret Supplier', 'internal-only-note', '+962791234567']) expect(JSON.stringify(res.body), path).not.toContain(secret);
    }
  });

  it("stops a customer from reading or changing another customer's resources", async () => {
    await as(tokenB, http().get(`${C}/orders/${orderA}`)).expect(404);
    await as(tokenB, http().post(`${C}/orders/${orderA}/cancel`)).send({}).expect(404);
    await as(tokenB, http().get(`${C}/addresses/${addressA}`)).expect(404);
    await as(tokenB, http().patch(`${C}/addresses/${addressA}`)).send({ street: 'Hijacked' }).expect(404);
    await as(tokenB, http().delete(`${C}/addresses/${addressA}`)).expect(404);
    expect((await as(tokenB, http().get(`${C}/orders`)).expect(200)).body.data).toEqual([]);
    expect((await as(tokenB, http().get(`${C}/cart`)).expect(200)).body.data.items ?? []).toHaveLength(0);
    expect((await as(tokenB, http().get(`${C}/wishlist`)).expect(200)).body.data).toEqual([]);
    expect((await as(tokenB, http().get(`${C}/reviews`)).expect(200)).body.data).toEqual([]);
    expect((await db.collection('addresses').findOne({ street: 'Hijacked' }))).toBeNull();
  });

  it('rejects anonymous callers and customer tokens on protected and admin routes', async () => {
    for (const path of ['/me', '/orders', '/cart', '/addresses', '/notifications', '/wishlist']) await http().get(`${C}${path}`).expect(401);
    for (const path of ['/orders', '/customers', '/products', '/suppliers', '/finance/report', '/dashboard/cards', '/settings']) {
      await http().get(`${A}${path}`).expect(401);
      const res = await as(tokenA, http().get(`${A}${path}`));
      expect([401, 403], path).toContain(res.status);
    }
  });

  it('rate limits repeated admin login attempts', async () => {
    await redis.flushdb();
    const statuses: number[] = [];
    for (let i = 0; i < 30; i++) statuses.push((await http().post(`${A}/auth/login`).send({ email: 'boss@example.test', password: 'wrong-password-x' })).status);
    expect(statuses).toContain(429);
  });
});

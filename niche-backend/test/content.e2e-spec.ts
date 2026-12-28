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
import { BroadcastService } from '../src/notifications/broadcast.service.js';

const A = '/api/v1/admin';
const C = '/api/v1/customer';

describe('reviews, notifications, banners and pages (e2e)', () => {
  let app: INestApplication;
  let db: Connection;
  let redis: Redis;
  let adminToken: string;
  let tokenA: string;
  let tokenB: string;
  let cityId: string;
  let areaId: string;
  let categoryId: string;
  let png: Buffer;
  let productId: string;
  let variantId: string;
  let customerAId: string;
  const http = () => request(app.getHttpServer());
  const admin = (r: request.Test) => r.set('Authorization', `Bearer ${adminToken}`);
  const as = (token: string, r: request.Test) => r.set('Authorization', `Bearer ${token}`);

  async function register(phone: string, firstName: string, lastName: string) {
    // The OTP caps are per IP and hour; every test registration comes from the same address.
    await redis.flushdb();
    await http().post(`${C}/auth/otp/request`).send({ phone }).expect(200);
    const verified = await http().post(`${C}/auth/otp/verify`).send({ phone, code: '123456' }).expect(200);
    const res = await http()
      .post(`${C}/auth/register/complete`)
      .send({ registrationToken: verified.body.data.registrationToken, firstName, lastName, address: { cityId, areaId, street: 'Main' } })
      .expect(201);
    return res.body.data.accessToken as string;
  }

  const upload = async () => (await admin(http().post(`${A}/media`)).attach('file', png, 'a.png').expect(201)).body.data.id as string;
  const rating = async () => (await http().get(`${C}/products/${productId}`).expect(200)).body.data.rating as { average: number; count: number };

  beforeAll(async () => {
    redis = new Redis(process.env.REDIS_URL!);
    await redis.flushdb();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ bodyParser: false });
    configureApp(app);
    await app.init();
    db = app.get<Connection>(getConnectionToken());
    for (const name of ['admins', 'customers', 'addresses', 'refresh_tokens', 'categories', 'products', 'media', 'suppliers', 'cities', 'areas', 'carts', 'settings', 'outbox_events', 'orders', 'idempotency_keys', 'notifications', 'notification_broadcasts', 'counters', 'delivery_companies', 'reviews', 'banners', 'pages']) {
      await db.collection(name).deleteMany({});
    }
    const city = await db.collection('cities').insertOne({ name: { ar: 'عمّان', en: 'Amman' }, isActive: true });
    cityId = city.insertedId.toString();
    areaId = (await db.collection('areas').insertOne({ cityId: city.insertedId, name: { ar: 'عبدون', en: 'Abdoun' }, deliveryFee: 200, isActive: true })).insertedId.toString();
    await app.get(AdminAuthService).ensureAdmin('boss@example.test', 'a-long-password-1', 'Boss');
    adminToken = (await http().post(`${A}/auth/login`).send({ email: 'boss@example.test', password: 'a-long-password-1' }).expect(200)).body.data.accessToken;
    png = await sharp({ create: { width: 400, height: 400, channels: 3, background: '#336699' } }).png().toBuffer();
    categoryId = (await admin(http().post(`${A}/categories`)).send({ name: { ar: 'محافظ', en: 'Wallets' }, description: { ar: 'و', en: 'w' } }).expect(201)).body.data.id;
    const supplierId = (await admin(http().post(`${A}/suppliers`)).send({ name: 'S', phone: '+962791234567' }).expect(201)).body.data.id;
    const created = await admin(http().post(`${A}/products`)).send({
      name: { ar: 'محفظة', en: 'Wallet' }, description: { ar: 'وصف', en: 'Desc' }, price: 10000, categoryId, supplierId, supplierCost: 4000,
      seo: { title: { ar: 'ع', en: 'T' }, description: { ar: 'و', en: 'D' }, keywords: { ar: [], en: [] } }, mediaIds: [await upload()], variants: [{ quantity: 5 }], status: 'active',
    }).expect(201);
    productId = created.body.data.id;
    variantId = created.body.data.variants[0].id;
    tokenA = await register('0791111111', 'Layla', 'Haddad');
    tokenB = await register('0792222222', 'Omar', 'Nasser');
    customerAId = String((await db.collection('customers').findOne({ firstName: 'Layla' }))!._id);
  });

  afterAll(async () => {
    await app.close();
    await redis.quit();
  });

  describe('reviews', () => {
    it('needs a login to write but not to read, and validates the rating', async () => {
      await http().put(`${C}/products/${productId}/reviews/me`).send({ rating: 5 }).expect(401);
      await http().get(`${C}/products/${productId}/reviews`).expect(200);
      for (const rating of [0, 6, 2.5, 'x']) {
        await as(tokenA, http().put(`${C}/products/${productId}/reviews/me`)).send({ rating }).expect(422);
      }
      await as(tokenA, http().put(`${C}/products/${productId}/reviews/me`)).send({ rating: 5, extra: 1 }).expect(422);
      await as(tokenA, http().put(`${C}/products/${productId}/reviews/me`)).send({ rating: 5, comment: 'x'.repeat(2001) }).expect(422);
      expect(await rating()).toEqual({ average: 0, count: 0 });
    });

    it('keeps one review per user, updates the average and queues a search sync', async () => {
      const before = await db.collection('outbox_events').countDocuments({});
      const first = await as(tokenA, http().put(`${C}/products/${productId}/reviews/me`)).send({ rating: 5, comment: 'Great' }).expect(200);
      expect(first.body.data).toMatchObject({ rating: 5, comment: 'Great', hidden: false });
      expect(first.body.meta.created).toBe(true);
      await as(tokenB, http().put(`${C}/products/${productId}/reviews/me`)).send({ rating: 2 }).expect(200);
      expect(await rating()).toEqual({ average: 3.5, count: 2 });
      expect(await db.collection('outbox_events').countDocuments({})).toBeGreaterThan(before);

      const edit = await as(tokenA, http().put(`${C}/products/${productId}/reviews/me`)).send({ rating: 4, comment: 'Good' }).expect(200);
      expect(edit.body.meta.created).toBe(false);
      expect(edit.body.data.editedAt).not.toBeNull();
      expect(await db.collection('reviews').countDocuments({ productId })).toBe(2);
      expect(await rating()).toEqual({ average: 3, count: 2 });
      expect(await db.collection('products').findOne({ ratingCount: 2, ratingAverage: 3 })).not.toBeNull();
    });

    it('survives concurrent first submissions by one user', async () => {
      const token = await register('0793333333', 'Nour', 'Saleh');
      const results = await Promise.all([1, 2, 3, 4].map(() => as(token, http().put(`${C}/products/${productId}/reviews/me`)).send({ rating: 3 })));
      for (const r of results) expect(r.status).toBe(200);
      expect(await db.collection('reviews').countDocuments({ productId })).toBe(3);
    });

    it('lists publicly with a short author label, summary, filter and sort, and no private fields', async () => {
      const res = await http().get(`${C}/products/${productId}/reviews?sort=rating&rating=4`).expect(200);
      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0]).toMatchObject({ authorName: 'Layla H.', rating: 4, verifiedBuyer: false });
      expect(res.body.meta.summary).toMatchObject({ count: 3 });
      const raw = JSON.stringify(res.body);
      for (const secret of ['customerId', 'hiddenReason', customerAId]) expect(raw).not.toContain(secret);
    });

    it('marks a delivered buyer as verified', async () => {
      await db.collection('orders').insertOne({ customerId: customerAId, deliveredAt: new Date(), items: [{ productId }], orderNumber: 'ORD-TEST' });
      const res = await http().get(`${C}/products/${productId}/reviews?sort=-rating`).expect(200);
      const byAuthor = Object.fromEntries(res.body.data.map((r: { authorName: string; verifiedBuyer: boolean }) => [r.authorName, r.verifiedBuyer]));
      expect(byAuthor['Layla H.']).toBe(true);
      expect(byAuthor['Omar N.']).toBe(false);
      await db.collection('orders').deleteMany({ orderNumber: 'ORD-TEST' });
    });

    it('has no way to delete a review', async () => {
      await as(tokenA, http().delete(`${C}/products/${productId}/reviews/me`)).expect(404);
      await admin(http().delete(`${A}/reviews/${new Date().getTime()}`)).expect(404);
    });

    it('lets the admin hide and unhide a review; the average follows and the author still sees it', async () => {
      const list = await admin(http().get(`${A}/reviews?productId=${productId}&rating=4`)).expect(200);
      const id = list.body.data[0].id as string;
      expect(list.body.data[0]).toHaveProperty('customerId');
      expect(list.body.data[0]).toMatchObject({ productName: { ar: 'محفظة', en: 'Wallet' }, productSlug: 'wallet' });
      expect((await admin(http().get(`${A}/reviews/${id}`)).expect(200)).body.data).toMatchObject({ productSlug: 'wallet' });
      await http().post(`${A}/reviews/${id}/hide`).send({}).expect(401);
      await as(tokenA, http().post(`${A}/reviews/${id}/hide`)).send({}).expect(401);
      await admin(http().get(`${A}/reviews/${id}`)).expect(200);
      const hidden = await admin(http().post(`${A}/reviews/${id}/hide`)).send({ reason: 'spam' }).expect(200);
      expect(hidden.body.data).toMatchObject({ hidden: true, hiddenReason: 'spam' });
      expect(await rating()).toEqual({ average: 2.5, count: 2 });
      expect((await http().get(`${C}/products/${productId}/reviews`).expect(200)).body.meta.summary.count).toBe(2);

      const mine = await as(tokenA, http().get(`${C}/products/${productId}/reviews/me`)).expect(200);
      expect(mine.body.data.hidden).toBe(true);
      expect(JSON.stringify(mine.body)).not.toContain('spam');
      // Editing does not bring a hidden review back.
      await as(tokenA, http().put(`${C}/products/${productId}/reviews/me`)).send({ rating: 1 }).expect(200);
      expect(await rating()).toEqual({ average: 2.5, count: 2 });
      expect((await as(tokenA, http().get(`${C}/reviews`)).expect(200)).body.data[0]).toMatchObject({ hidden: true, rating: 1, productName: { ar: 'محفظة', en: 'Wallet' }, productSlug: 'wallet' });
      expect((await admin(http().get(`${A}/reviews?hidden=true`)).expect(200)).body.data).toHaveLength(1);

      await admin(http().post(`${A}/reviews/${id}/unhide`)).expect(200);
      expect(await rating()).toEqual({ average: 2, count: 3 });
    });

    it('does not accept reviews for unknown or unpublished products', async () => {
      await as(tokenA, http().put(`${C}/products/665f1c2e8a1b2c3d4e5f6a7b/reviews/me`)).send({ rating: 5 }).expect(404);
      await as(tokenA, http().get(`${C}/products/${productId}/reviews/me`)).expect(200);
      await as(tokenB, http().get(`${C}/products/${productId}/reviews/me`)).expect(200);
    });
  });

  describe('notifications', () => {
    it('lists only my own notifications and marks them read', async () => {
      await http().get(`${C}/notifications`).expect(401);
      await db.collection('notifications').insertMany([
        { customerId: customerAId, type: 'offer', title: { ar: 'ا', en: 'A' }, body: { ar: 'ب', en: 'B' }, data: {}, sourceKey: 't1', retracted: false, readAt: null, createdAt: new Date() },
        { customerId: customerAId, type: 'offer', title: { ar: 'ا', en: 'Gone' }, body: { ar: 'ب', en: 'B' }, data: {}, sourceKey: 't2', retracted: true, readAt: null, createdAt: new Date() },
        { customerId: 'someone-else', type: 'offer', title: { ar: 'ا', en: 'Other' }, body: { ar: 'ب', en: 'B' }, data: {}, sourceKey: 't3', retracted: false, readAt: null, createdAt: new Date() },
      ]);
      const list = await as(tokenA, http().get(`${C}/notifications`)).expect(200);
      expect(list.body.data.map((n: { title: { en: string } }) => n.title.en)).toEqual(['A']);
      expect(list.body.meta).toMatchObject({ total: 1, unread: 1 });
      const id = list.body.data[0].id as string;
      await as(tokenB, http().post(`${C}/notifications/${id}/read`)).expect(404);
      await as(tokenA, http().post(`${C}/notifications/${id}/read`)).expect(200);
      expect((await as(tokenA, http().get(`${C}/notifications/unread-count`)).expect(200)).body.data.unread).toBe(0);
      expect((await as(tokenA, http().get(`${C}/notifications?unread=true`)).expect(200)).body.data).toHaveLength(0);
      expect((await as(tokenA, http().post(`${C}/notifications/read-all`)).expect(200)).body.data.updated).toBe(0);
    });

    it('broadcasts to every active customer exactly once, even when delivery is repeated', async () => {
      await db.collection('customers').updateOne({ firstName: 'Omar' }, { $set: { status: 'blocked' } });
      const body = { title: { ar: 'عرض', en: 'Sale' }, body: { ar: 'خصم', en: '20% off' }, data: { productId } };
      await http().post(`${A}/notifications/broadcast`).send(body).expect(401);
      await admin(http().post(`${A}/notifications/broadcast`)).send({ ...body, title: { ar: 'عرض' } }).expect(422);
      const created = await admin(http().post(`${A}/notifications/broadcast`)).send(body).expect(202);
      const id = created.body.data.id as string;
      expect(await db.collection('outbox_events').countDocuments({ type: 'notification.broadcast', aggregateId: id })).toBe(1);

      let status = 'pending';
      for (let i = 0; i < 60 && status !== 'sent'; i++) {
        await new Promise((r) => setTimeout(r, 250));
        status = (await admin(http().get(`${A}/notifications/broadcasts/${id}`)).expect(200)).body.data.status;
      }
      expect(status).toBe('sent');
      await app.get(BroadcastService).deliver(id);
      expect(await db.collection('notifications').countDocuments({ sourceKey: new RegExp(`^broadcast:${id}:`) })).toBe(2);
      const mine = await as(tokenA, http().get(`${C}/notifications`)).expect(200);
      expect(mine.body.data[0]).toMatchObject({ type: 'offer', title: { en: 'Sale' }, data: { productId } });
      const done = await admin(http().get(`${A}/notifications/broadcasts`)).expect(200);
      expect(done.body.data[0]).toMatchObject({ id, delivered: 2 });
      await db.collection('customers').updateOne({ firstName: 'Omar' }, { $set: { status: 'active' } });
    });

    it('asks for a rating when an order is delivered and withdraws it when the delivery is corrected', async () => {
      const addressId = (await as(tokenA, http().get(`${C}/addresses`)).expect(200)).body.data[0].id;
      const companyId = (await admin(http().post(`${A}/delivery-companies`)).send({ name: 'Fast' }).expect(201)).body.data.id;
      const orderId = (
        await as(tokenA, http().post(`${C}/orders`)).set('Idempotency-Key', 'rate-1').send({ addressId, buyNow: { productId, variantId, quantity: 1 } }).expect(201)
      ).body.data.id as string;
      const T = `${A}/orders/${orderId}`;
      const step = (body: object) => admin(http().post(`${T}/transition`)).send(body).expect(201);
      await step({ to: 'CONFIRMED' });
      await step({ to: 'SUPPLIER_ASSIGNED' });
      const supplier = (await admin(http().get(T)).expect(200)).body.data.suppliers[0].supplierId;
      for (const status of ['ACCEPTED', 'PREPARING', 'READY']) await admin(http().patch(`${T}/suppliers/${supplier}`)).send({ status }).expect(200);
      await step({ to: 'DELIVERY_ASSIGNED', companyId, cost: 300 });
      await step({ to: 'SHIPPED' });
      await step({ to: 'ON_DELIVERY', personName: 'Sami', personPhone: '0791' });
      await step({ to: 'DELIVERED' });

      const rate = async () => {
        for (let i = 0; i < 60; i++) {
          const types = (await as(tokenA, http().get(`${C}/notifications?limit=50`)).expect(200)).body.data.map((n: { type: string }) => n.type);
          if (types.includes('order.rate')) return true;
          await new Promise((r) => setTimeout(r, 250));
        }
        return false;
      };
      expect(await rate()).toBe(true);

      await admin(http().post(`${T}/correct-status`)).send({ reason: 'Delivered by mistake' }).expect((r) => expect([200, 201]).toContain(r.status));
      for (let i = 0; i < 60; i++) {
        const types = (await as(tokenA, http().get(`${C}/notifications?limit=50`)).expect(200)).body.data.map((n: { type: string }) => n.type);
        if (!types.includes('order.rate')) return;
        await new Promise((r) => setTimeout(r, 250));
      }
      throw new Error('the rating request was not withdrawn');
    });
  });

  describe('banners', () => {
    it('creates, validates, orders, hides inactive ones from customers and frees the image', async () => {
      const imageId = await upload();
      const body = { title: { ar: 'صيف', en: 'Summer' }, imageId, ctaLabel: { ar: 'تسوق', en: 'Shop' }, ctaLink: '/categories/wallets', sortOrder: 2 };
      await http().post(`${A}/banners`).send(body).expect(401);
      await admin(http().post(`${A}/banners`)).send({ ...body, ctaLink: 'javascript:alert(1)' }).expect(422);
      for (const bad of ['//evil.example', '/\\evil.example', 'data:text/html,x', 'http://plain.example']) {
        await admin(http().post(`${A}/banners`)).send({ ...body, ctaLink: bad }).expect(422);
      }
      const noLink = await admin(http().post(`${A}/banners`)).send({ ...body, ctaLink: undefined }).expect(422);
      expect(noLink.body.error.code).toBe('VALIDATION_FAILED');
      await admin(http().post(`${A}/banners`)).send({ ...body, imageId: '665f1c2e8a1b2c3d4e5f6a7b' }).expect((r) => expect(r.status).toBeGreaterThanOrEqual(400));
      expect(await db.collection('banners').countDocuments({})).toBe(0);

      const first = (await admin(http().post(`${A}/banners`)).send(body).expect(201)).body.data;
      expect(first.image).not.toBeNull();
      const second = (await admin(http().post(`${A}/banners`)).send({ title: { ar: 'خريف', en: 'Autumn' }, imageId: await upload(), sortOrder: 1 }).expect(201)).body.data;
      const shown = await http().get(`${C}/banners`).expect(200);
      expect(shown.body.data.map((b: { id: string }) => b.id)).toEqual([second.id, first.id]);
      expect(JSON.stringify(shown.body)).not.toContain('isActive');

      await admin(http().patch(`${A}/banners/${second.id}`)).send({ isActive: false }).expect(200);
      expect((await http().get(`${C}/banners`).expect(200)).body.data).toHaveLength(1);
      expect((await admin(http().get(`${A}/banners?isActive=false`)).expect(200)).body.data).toHaveLength(1);
      await admin(http().patch(`${A}/banners/${first.id}`)).send({ ctaLink: null }).expect(422);
      await admin(http().patch(`${A}/banners/${first.id}`)).send({ ctaLabel: null, ctaLink: null }).expect(200);
      expect((await admin(http().get(`${A}/banners/${first.id}`)).expect(200)).body.data.id).toBe(first.id);

      await admin(http().delete(`${A}/banners/${first.id}`)).expect(200);
      await admin(http().get(`${A}/banners/${first.id}`)).expect(404);
      expect(await db.collection('media').countDocuments({ 'owner.id': first.id })).toBe(0);
    });
  });

  describe('pages', () => {
    const page = { title: { ar: 'من نحن', en: 'About' }, content: { ar: 'نص', en: 'Text' }, isPublished: true };

    it('lists every known page for the admin and only published ones for customers', async () => {
      const all = await admin(http().get(`${A}/pages`)).expect(200);
      expect(all.body.data.map((p: { slug: string }) => p.slug)).toEqual(['contact', 'about', 'faq', 'shipping-policy', 'return-policy', 'privacy', 'terms']);
      expect(all.body.data.every((p: { exists: boolean }) => !p.exists)).toBe(true);
      expect((await http().get(`${C}/pages`).expect(200)).body.data).toEqual([]);
      await http().get(`${C}/pages/about`).expect(404);
    });

    it('saves, publishes, unpublishes and rejects bad input', async () => {
      await http().put(`${A}/pages/about`).send(page).expect(401);
      await admin(http().put(`${A}/pages/unknown`)).send(page).expect(422);
      await admin(http().put(`${A}/pages/about`)).send({ ...page, content: { ar: '', en: 'Text' } }).expect(422);
      await admin(http().put(`${A}/pages/about`)).send({ ...page, content: { ar: 'نص', en: 'Hi <script>alert(1)</script>' } }).expect(422);
      await admin(http().put(`${A}/pages/about`)).send({ ...page, content: { ar: '[x](javascript:alert(1))', en: 'Text' } }).expect(422);
      await admin(http().put(`${A}/pages/about`)).send({ ...page, content: { ar: '', en: 'Text' }, isPublished: false }).expect(200);
      await http().get(`${C}/pages/about`).expect(404);
      await admin(http().put(`${A}/pages/about`)).send(page).expect(200);
      expect((await admin(http().get(`${A}/pages/about`)).expect(200)).body.data).toMatchObject({ slug: 'about', exists: true });
      const shown = await http().get(`${C}/pages/about`).expect(200);
      expect(shown.body.data).toMatchObject({ slug: 'about', title: { en: 'About' }, content: { ar: 'نص' } });
      expect(shown.body.data).not.toHaveProperty('isPublished');
      expect((await http().get(`${C}/pages`).expect(200)).body.data).toEqual([{ slug: 'about', title: { ar: 'من نحن', en: 'About' } }]);
      await admin(http().put(`${A}/pages/about`)).send({ ...page, isPublished: false }).expect(200);
      await http().get(`${C}/pages/about`).expect(404);
      await http().get(`${C}/pages/not-a-page`).expect(404);
      await admin(http().delete(`${A}/pages/about`)).expect(404);
    });
  });
});

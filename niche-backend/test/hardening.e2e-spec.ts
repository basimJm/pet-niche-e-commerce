import type { INestApplication } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { Redis } from 'ioredis';
import type { Connection } from 'mongoose';
import request from 'supertest';
import { AdminAuthService } from '../src/admins/application/admin-auth.service.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { RATE_LIMITER } from '../src/shared/application/rate-limiter.js';

const A = '/api/v1/admin';
const C = '/api/v1/customer';

/** The limiter's Redis is "down" while `down` is true, otherwise it counts in memory. */
const limiter = { down: false, counts: new Map<string, number>() };

describe('hardening (e2e)', () => {
  let app: INestApplication;
  let db: Connection;
  let redis: Redis;
  let adminToken: string;
  const http = () => request(app.getHttpServer());
  const admin = (r: request.Test) => r.set('Authorization', `Bearer ${adminToken}`);

  beforeAll(async () => {
    redis = new Redis(process.env.REDIS_URL!);
    await redis.flushdb();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(RATE_LIMITER)
      .useValue({
        // Real counting when "up" so the spoofing tests exercise real limits; throws like a lost Redis when "down".
        async consume(key: string, max: number, windowSeconds: number) {
          if (limiter.down) throw new Error('ECONNREFUSED redis');
          const count = (limiter.counts.get(key) ?? 0) + 1;
          limiter.counts.set(key, count);
          return { allowed: count <= max, limit: max, remaining: Math.max(0, max - count), retryAfterSeconds: windowSeconds };
        },
      })
      .compile();
    app = moduleRef.createNestApplication({ bodyParser: false });
    configureApp(app);
    await app.init();
    db = app.get<Connection>(getConnectionToken());
    for (const name of ['admins', 'customers', 'refresh_tokens', 'orders']) await db.collection(name).deleteMany({});
    await app.get(AdminAuthService).ensureAdmin('boss@example.test', 'a-long-password-1', 'Boss');
    adminToken = (await http().post(`${A}/auth/login`).send({ email: 'boss@example.test', password: 'a-long-password-1' }).expect(200)).body.data.accessToken;
  });

  beforeEach(() => {
    limiter.down = false;
    limiter.counts.clear();
  });

  afterAll(async () => {
    await app.close();
    await redis.quit();
  });

  describe('when the rate limiter (Redis) is down', () => {
    it.each([
      ['OTP request', () => http().post(`${C}/auth/otp/request`).send({ phone: '0791111111' })],
      ['OTP verify', () => http().post(`${C}/auth/otp/verify`).send({ phone: '0791111111', code: '123456' })],
      ['customer refresh', () => http().post(`${C}/auth/refresh`)],
      ['admin login', () => http().post(`${A}/auth/login`).send({ email: 'boss@example.test', password: 'a-long-password-1' })],
      ['order creation', () => http().post(`${C}/orders`).set('Idempotency-Key', 'k-1').send({})],
    ])('refuses %s with 503 SERVICE_UNAVAILABLE', async (_name, call) => {
      limiter.down = true;
      const res = await call().expect(503);
      expect(res.body.error.code).toBe('SERVICE_UNAVAILABLE');
    });

    it('keeps serving the other routes (RATE_LIMIT_FAIL_OPEN)', async () => {
      limiter.down = true;
      await http().get(`${C}/products`).expect(200);
      await admin(http().get(`${A}/customers`)).expect(200);
    });
  });

  describe('client IP and rate limits', () => {
    const otp = (n: number) => http().post(`${C}/auth/otp/request`).send({ phone: `07911000${String(n).padStart(2, '0')}` });

    it('counts per connection address, so changing X-Forwarded-For or CF-Connecting-IP does not reset the limit', async () => {
      await otp(1).set('X-Forwarded-For', '1.1.1.1').set('CF-Connecting-IP', '2.2.2.2').expect(200);
      await otp(2).set('X-Forwarded-For', '3.3.3.3').set('CF-Connecting-IP', '4.4.4.4').expect(200);
      const blocked = await otp(3).set('X-Forwarded-For', '5.5.5.5').set('CF-Connecting-IP', '6.6.6.6').set('X-Real-IP', '7.7.7.7').expect(429);
      expect(blocked.body.error.code).toBe('RATE_LIMITED');
    });
  });

  describe('error language', () => {
    it('localizes admin login errors by Accept-Language', async () => {
      const ar = await http().post(`${A}/auth/login`).set('Accept-Language', 'ar').send({ email: 'nobody@example.test', password: 'wrong-password-1' }).expect(401);
      const en = await http().post(`${A}/auth/login`).set('Accept-Language', 'en').send({ email: 'nobody@example.test', password: 'wrong-password-1' }).expect(401);
      expect(ar.body.error.code).toBe('INVALID_CREDENTIALS');
      expect(en.body.error.code).toBe('INVALID_CREDENTIALS');
      expect(en.body.error.message).toMatch(/[A-Za-z]/);
      expect(ar.body.error.message).toMatch(/[\u0600-\u06FF]/);
      expect(ar.body.error.message).not.toBe(en.body.error.message);
    });

    it('localizes customer OTP errors by Accept-Language', async () => {
      await http().post(`${C}/auth/otp/request`).send({ phone: '0793333333' }).expect(200);
      const ar = await http().post(`${C}/auth/otp/verify`).set('Accept-Language', 'ar').send({ phone: '0793333333', code: '000000' }).expect(400);
      const en = await http().post(`${C}/auth/otp/verify`).set('Accept-Language', 'en').send({ phone: '0793333333', code: '000001' }).expect(400);
      expect(ar.body.error.code).toBe('OTP_INVALID');
      expect(ar.body.error.message).toMatch(/[\u0600-\u06FF]/);
      expect(en.body.error.message).not.toMatch(/[\u0600-\u06FF]/);
    });
  });

  describe('admin pages and customer tags', () => {
    it('returns 404 for an unknown page slug on GET and keeps 422 on PUT', async () => {
      const res = await admin(http().get(`${A}/pages/not-a-page`)).expect(404);
      expect(res.body.error.code).toBe('RESOURCE_NOT_FOUND');
      await admin(http().get(`${A}/pages/about`)).expect(200);
      await admin(http().put(`${A}/pages/not-a-page`)).send({ title: { ar: 'ع', en: 'E' }, content: { ar: 'ع', en: 'E' }, isPublished: false }).expect(422);
    });

    it('lists the distinct customer tags, sorted, for admins only', async () => {
      await db.collection('customers').insertMany([
        { phone: '+962791000001', firstName: 'A', lastName: 'A', status: 'active', tags: ['vip', 'wholesale'], notes: '' },
        { phone: '+962791000002', firstName: 'B', lastName: 'B', status: 'active', tags: ['vip', 'early'], notes: '' },
        { phone: '+962791000003', firstName: 'C', lastName: 'C', status: 'active', tags: [], notes: '' },
      ]);
      await http().get(`${A}/customers/tags`).expect(401);
      const res = await admin(http().get(`${A}/customers/tags`)).expect(200);
      expect(res.body.data).toEqual(['early', 'vip', 'wholesale']);
    });
  });
});

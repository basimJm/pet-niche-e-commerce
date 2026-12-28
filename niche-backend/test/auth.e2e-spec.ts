import type { INestApplication } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { Redis } from 'ioredis';
import { Types, type Connection } from 'mongoose';
import request from 'supertest';
import { AdminAuthService } from '../src/admins/application/admin-auth.service.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';

const ORIGIN = 'http://localhost:3001';
const CODE = '123456';
const PRIVATE_FIELDS = ['notes', 'tags', 'status', 'blockReason', 'blockedAt', 'lastLoginAt'];

describe('auth and customers (e2e)', () => {
  let app: INestApplication;
  let db: Connection;
  let cityId: string;
  let areaId: string;
  const http = () => request(app.getHttpServer());
  let redis: Redis;

  // This suite sends many OTP calls from one IP; the route limiter itself is covered in foundation.e2e-spec.
  const resetRouteLimits = async () => {
    const keys = await redis.keys('rl:*');
    if (keys.length) await redis.del(...keys);
  };
  beforeEach(resetRouteLimits);

  beforeAll(async () => {
    redis = new Redis(process.env.REDIS_URL!);
    await redis.flushdb();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ bodyParser: false });
    configureApp(app);
    await app.init();
    db = app.get<Connection>(getConnectionToken());
    for (const name of ['customers', 'addresses', 'refresh_tokens', 'admins', 'cities', 'areas']) {
      await db.collection(name).deleteMany({});
    }
    const city = await db.collection('cities').insertOne({ name: { ar: 'عمّان', en: 'Amman' }, isActive: true });
    const area = await db.collection('areas').insertOne({ cityId: city.insertedId, name: { ar: 'عبدون', en: 'Abdoun' }, deliveryFee: 200, isActive: true });
    cityId = city.insertedId.toString();
    areaId = area.insertedId.toString();
    await app.get(AdminAuthService).ensureAdmin('boss@example.test', 'a-long-password-1', 'Boss');
  });

  afterAll(async () => {
    await app.close();
    await redis.quit();
  });

  const refreshCookie = (res: request.Response, name: string) =>
    (res.headers['set-cookie'] as unknown as string[] | undefined)?.find((c) => c.startsWith(`${name}=`));

  async function register(phone: string) {
    await resetRouteLimits();
    await http().post('/api/v1/customer/auth/otp/request').send({ phone }).expect(200);
    const verified = await http().post('/api/v1/customer/auth/otp/verify').send({ phone, code: CODE }).expect(200);
    expect(verified.body.data.isNewUser).toBe(true);
    const res = await http()
      .post('/api/v1/customer/auth/register/complete')
      .send({
        registrationToken: verified.body.data.registrationToken,
        firstName: 'Omar',
        lastName: 'Haddad',
        address: { cityId, areaId, street: 'Main St' },
      })
      .expect(201);
    return res;
  }

  it('registers a new customer, creating the account and first default address', async () => {
    const res = await register('0791234567');
    expect(res.body.data.customer).toMatchObject({ phone: '+962791234567', firstName: 'Omar' });
    expect(res.body.data.accessToken).toEqual(expect.any(String));
    expect(res.body.data.refreshToken).toBeUndefined();

    const cookie = refreshCookie(res, 'customer_rt')!;
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(cookie).toMatch(/Path=\/api\/v1\/customer\/auth/);

    const addresses = await http()
      .get('/api/v1/customer/addresses')
      .set('Authorization', `Bearer ${res.body.data.accessToken}`)
      .expect(200);
    expect(addresses.body.data).toHaveLength(1);
    expect(addresses.body.data[0]).toMatchObject({ isDefault: true, recipientName: 'Omar Haddad', phone: '+962791234567' });
  });

  it('signs an existing customer in through OTP', async () => {
    await new Promise((r) => setTimeout(r, 1100));
    await http().post('/api/v1/customer/auth/otp/request').send({ phone: '+962791234567' }).expect(200);
    const res = await http()
      .post('/api/v1/customer/auth/otp/verify')
      .send({ phone: '00962791234567', code: CODE })
      .expect(200);
    expect(res.body.data).toMatchObject({ isNewUser: false, customer: { phone: '+962791234567' } });
    expect(refreshCookie(res, 'customer_rt')).toBeDefined();
  });

  it('returns localized OTP errors', async () => {
    const phone = '0792000001';
    await http().post('/api/v1/customer/auth/otp/request').send({ phone }).expect(200);
    const res = await http()
      .post('/api/v1/customer/auth/otp/verify')
      .set('Accept-Language', 'ar')
      .send({ phone, code: '000000' })
      .expect(400);
    expect(res.body.error).toMatchObject({ code: 'OTP_INVALID', message: 'الرمز غير صحيح. المحاولات المتبقية: 4.' });
    const early = await http().post('/api/v1/customer/auth/otp/request').send({ phone }).expect(429);
    expect(early.body.error.code).toBe('OTP_RESEND_TOO_SOON');
    await resetRouteLimits();
    await http().post('/api/v1/customer/auth/otp/request').send({ phone: '12345' }).expect(422);
  });

  it('rejects unknown fields and bad tokens', async () => {
    await http().post('/api/v1/customer/auth/otp/request').send({ phone: '0791234567', admin: true }).expect(422);
    const res = await http().get('/api/v1/customer/me').expect(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
    await http().get('/api/v1/customer/me').set('Authorization', 'Bearer junk').expect(401);
  });

  describe('refresh tokens', () => {
    let first: string;
    let access: string;

    beforeAll(async () => {
      const res = await register('0791000001');
      first = refreshCookie(res, 'customer_rt')!.split(';')[0]!;
      access = res.body.data.accessToken;
    });

    it('rotates on every use and honours the grace window for concurrent calls', async () => {
      const [a, b] = await Promise.all([
        http().post('/api/v1/customer/auth/refresh').set('Cookie', first).expect(200),
        http().post('/api/v1/customer/auth/refresh').set('Cookie', first).expect(200),
      ]);
      expect(refreshCookie(a, 'customer_rt')).not.toEqual(refreshCookie(b, 'customer_rt'));
      expect(a.body.data.accessToken).toEqual(expect.any(String));
      await http().get('/api/v1/customer/me').set('Authorization', `Bearer ${a.body.data.accessToken}`).expect(200);
    });

    it('fails without a cookie or with a cookie from a foreign origin', async () => {
      const none = await http().post('/api/v1/customer/auth/refresh').expect(401);
      expect(none.body.error.code).toBe('INVALID_REFRESH_TOKEN');
      await http().post('/api/v1/customer/auth/refresh').set('Origin', 'http://evil.test').set('Cookie', first).expect(403);
      await http().post('/api/v1/customer/auth/refresh').set('Origin', ORIGIN).set('Cookie', first).expect(200);
    });

    it('logout ends one session', async () => {
      const res = await register('0791000010');
      const cookie = refreshCookie(res, 'customer_rt')!.split(';')[0]!;
      const out = await http().post('/api/v1/customer/auth/logout').set('Cookie', cookie).expect(200);
      expect(out.body.data).toEqual({ loggedOut: true });
      await http().post('/api/v1/customer/auth/refresh').set('Cookie', cookie).expect(401);
    });

    it('logout-all ends every session', async () => {
      const refreshed = await http().post('/api/v1/customer/auth/refresh').set('Cookie', first).expect(200);
      const cookie = refreshCookie(refreshed, 'customer_rt')!.split(';')[0]!;
      await http()
        .post('/api/v1/customer/auth/logout-all')
        .set('Authorization', `Bearer ${refreshed.body.data.accessToken}`)
        .expect(200);
      await http().post('/api/v1/customer/auth/refresh').set('Cookie', cookie).expect(401);
      expect(access).toBeDefined();
    });
  });

  describe('admin', () => {
    let adminToken: string;
    let adminCookie: string;

    it('logs in, rejects bad credentials, and throttles repeated failures', async () => {
      for (let i = 0; i < 3; i++) {
        const bad = await http().post('/api/v1/admin/auth/login').send({ email: 'boss@example.test', password: 'wrong-password' }).expect(401);
        expect(bad.body.error.code).toBe('INVALID_CREDENTIALS');
      }
      const locked = await http().post('/api/v1/admin/auth/login').send({ email: 'boss@example.test', password: 'a-long-password-1' }).expect(429);
      expect(locked.body.error.code).toBe('TOO_MANY_LOGIN_ATTEMPTS');

      await redis.del('login:email:boss@example.test', ...(await redis.keys('login:ip:*')));

      const res = await http().post('/api/v1/admin/auth/login').send({ email: 'Boss@Example.test', password: 'a-long-password-1' }).expect(200);
      adminToken = res.body.data.accessToken;
      adminCookie = refreshCookie(res, 'admin_rt')!.split(';')[0]!;
      expect(res.body.data.admin).toMatchObject({ email: 'boss@example.test', role: 'owner' });
      expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|\$argon2/);
    });

    it('keeps customer and admin tokens separate', async () => {
      const customer = await register('0791000002');
      await http().get('/api/v1/admin/customers').set('Authorization', `Bearer ${customer.body.data.accessToken}`).expect(401);
      await http().get('/api/v1/customer/me').set('Authorization', `Bearer ${adminToken}`).expect(401);
      await http().post('/api/v1/admin/auth/refresh').set('Cookie', adminCookie).expect(200);
    });

    it('returns the signed-in admin, one customer, and ends the session on logout', async () => {
      const auth = { Authorization: `Bearer ${adminToken}` };
      expect((await http().get('/api/v1/admin/auth/me').set(auth).expect(200)).body.data).toMatchObject({ email: 'boss@example.test', role: 'owner' });
      const customer = await register('0791000009');
      const detail = await http().get(`/api/v1/admin/customers/${customer.body.data.customer.id}`).set(auth).expect(200);
      expect(Array.isArray(detail.body.data.addresses)).toBe(true);
      const login = await http().post('/api/v1/admin/auth/login').send({ email: 'boss@example.test', password: 'a-long-password-1' }).expect(200);
      const cookie = refreshCookie(login, 'admin_rt')!.split(';')[0]!;
      await http().post('/api/v1/admin/auth/logout').set('Cookie', cookie).expect(200);
    });

    it('lists customers with filters, and exposes private fields to admins only', async () => {
      const list = await http()
        .get('/api/v1/admin/customers?search=Omar&sort=-createdAt&limit=2')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(list.body.meta).toMatchObject({ page: 1, limit: 2 });
      expect(list.body.data[0]).toHaveProperty('notes');
      const tagged = await register('0791000008');
      const taggedId = tagged.body.data.customer.id as string;
      await http().patch(`/api/v1/admin/customers/${taggedId}/tags`).set('Authorization', `Bearer ${adminToken}`).send({ tags: ['vip'] }).expect(200);
      const byTag = await http().get('/api/v1/admin/customers?tag=vip').set('Authorization', `Bearer ${adminToken}`).expect(200);
      expect(byTag.body.data.map((c: { id: string }) => c.id)).toEqual([taggedId]);
      expect((await http().get('/api/v1/admin/customers?tag=nobody').set('Authorization', `Bearer ${adminToken}`).expect(200)).body.data).toEqual([]);
      await http().get('/api/v1/admin/customers?sort=password').set('Authorization', `Bearer ${adminToken}`).expect(422);
    });

    it('never leaks private fields to customers, even after an admin sets them', async () => {
      const created = await register('0791000003');
      const id = created.body.data.customer.id as string;
      const auth = { Authorization: `Bearer ${adminToken}` };
      await http().patch(`/api/v1/admin/customers/${id}/notes`).set(auth).send({ notes: 'SECRET-NOTE' }).expect(200);
      await http().patch(`/api/v1/admin/customers/${id}/tags`).set(auth).send({ tags: ['SECRET-TAG'] }).expect(200);

      const me = await http().get('/api/v1/customer/me').set('Authorization', `Bearer ${created.body.data.accessToken}`).expect(200);
      const addresses = await http().get('/api/v1/customer/addresses').set('Authorization', `Bearer ${created.body.data.accessToken}`).expect(200);
      for (const body of [created.body, me.body, addresses.body]) {
        const text = JSON.stringify(body);
        expect(text).not.toMatch(/SECRET-NOTE|SECRET-TAG/);
        for (const field of PRIVATE_FIELDS) expect(text).not.toContain(`"${field}"`);
      }
    });

    it('blocking ends all sessions immediately and prevents sign-in', async () => {
      const created = await register('0791000004');
      const id = created.body.data.customer.id as string;
      const cookie = refreshCookie(created, 'customer_rt')!.split(';')[0]!;
      const token = created.body.data.accessToken as string;
      await http().get('/api/v1/customer/me').set('Authorization', `Bearer ${token}`).expect(200);

      await http().post(`/api/v1/admin/customers/${id}/block`).set('Authorization', `Bearer ${adminToken}`).send({ reason: 'fraud' }).expect(201);

      const me = await http().get('/api/v1/customer/me').set('Authorization', `Bearer ${token}`).expect(403);
      expect(me.body.error.code).toBe('ACCOUNT_BLOCKED');
      await http().post('/api/v1/customer/auth/refresh').set('Cookie', cookie).expect(401);
      const otp = await http().post('/api/v1/customer/auth/otp/request').send({ phone: '0791000004' }).expect(403);
      expect(otp.body.error.code).toBe('ACCOUNT_BLOCKED');

      await http().post(`/api/v1/admin/customers/${id}/unblock`).set('Authorization', `Bearer ${adminToken}`).expect(201);
      await new Promise((r) => setTimeout(r, 1100));
      await resetRouteLimits();
      await http().post('/api/v1/customer/auth/otp/request').send({ phone: '0791000004' }).expect(200);
    });
  });

  describe('addresses', () => {
    let tokenA: string;
    let tokenB: string;
    let addressOfA: string;

    beforeAll(async () => {
      const a = await register('0791000005');
      const b = await register('0791000006');
      tokenA = a.body.data.accessToken;
      tokenB = b.body.data.accessToken;
      const list = await http().get('/api/v1/customer/addresses').set('Authorization', `Bearer ${tokenA}`);
      addressOfA = list.body.data[0].id;
    });

    it('lets a customer reach only their own addresses', async () => {
      const as = (t: string) => ({ Authorization: `Bearer ${t}` });
      await http().get(`/api/v1/customer/addresses/${addressOfA}`).set(as(tokenA)).expect(200);
      for (const call of [
        http().get(`/api/v1/customer/addresses/${addressOfA}`),
        http().patch(`/api/v1/customer/addresses/${addressOfA}`).send({ street: 'Hacked' }),
        http().post(`/api/v1/customer/addresses/${addressOfA}/default`),
        http().delete(`/api/v1/customer/addresses/${addressOfA}`),
      ]) {
        const res = await call.set(as(tokenB));
        expect(res.status).toBe(404);
        expect(res.body.error.code).toBe('RESOURCE_NOT_FOUND');
      }
      const still = await http().get(`/api/v1/customer/addresses/${addressOfA}`).set(as(tokenA)).expect(200);
      expect(still.body.data.street).toBe('Main St');
    });

    it('validates location, keeps one default, and re-assigns it on delete', async () => {
      const auth = { Authorization: `Bearer ${tokenB}` };
      const bad = await http().post('/api/v1/customer/addresses').set(auth).send({ cityId, areaId: new Types.ObjectId().toString(), street: 'X' }).expect(422);
      expect(bad.body.error.code).toBe('LOCATION_INVALID');

      const second = await http().post('/api/v1/customer/addresses').set(auth).send({ cityId, areaId, street: 'Second', isDefault: true }).expect(201);
      expect(second.body.data.isDefault).toBe(true);
      const list = await http().get('/api/v1/customer/addresses').set(auth).expect(200);
      expect(list.body.data.filter((a: { isDefault: boolean }) => a.isDefault)).toHaveLength(1);

      await http().delete(`/api/v1/customer/addresses/${second.body.data.id}`).set(auth).expect(200);
      const after = await http().get('/api/v1/customer/addresses').set(auth).expect(200);
      expect(after.body.data).toHaveLength(1);
      expect(after.body.data[0].isDefault).toBe(true);
    });

    it('updates an address, makes it default, and updates the profile name', async () => {
      const auth = { Authorization: `Bearer ${tokenB}` };
      const added = await http().post('/api/v1/customer/addresses').set(auth).send({ cityId, areaId, street: 'Third' }).expect(201);
      const patched = await http().patch(`/api/v1/customer/addresses/${added.body.data.id}`).set(auth).send({ street: 'Third St' }).expect(200);
      expect(patched.body.data.street).toBe('Third St');
      const made = await http().post(`/api/v1/customer/addresses/${added.body.data.id}/default`).set(auth).expect(200);
      expect(made.body.data.isDefault).toBe(true);
      const me = await http().patch('/api/v1/customer/me').set(auth).send({ firstName: 'Sami' }).expect(200);
      expect(me.body.data.firstName).toBe('Sami');
    });

    it('enforces the address limit', async () => {
      const auth = { Authorization: `Bearer ${tokenB}` };
      let last = 0;
      for (let i = 0; i < 12 && last !== 422; i++) {
        last = (await http().post('/api/v1/customer/addresses').set(auth).send({ cityId, areaId, street: `S${i}` })).status;
      }
      const res = await http().post('/api/v1/customer/addresses').set(auth).send({ cityId, areaId, street: 'over' }).expect(422);
      expect(res.body.error.code).toBe('ADDRESS_LIMIT_REACHED');
    });
  });
});

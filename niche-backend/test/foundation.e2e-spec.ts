import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Redis } from 'ioredis';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { ProbeModule } from './support/probe.module.js';

describe('foundation (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const redis = new Redis(process.env.REDIS_URL!);
    await redis.flushdb();
    await redis.quit();

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule, ProbeModule],
    }).compile();
    app = moduleRef.createNestApplication({ bodyParser: false });
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  it('wraps success in the shared envelope and sets a request id', async () => {
    const res = await http().get('/api/v1/health').expect(200);
    expect(res.body).toMatchObject({
      success: true,
      data: { status: 'ok' },
      meta: {},
      message: '',
    });
    expect(res.headers['x-request-id']).toMatch(/^[\w-]{8,64}$/);
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('reports readiness of MongoDB replica set and Redis', async () => {
    const res = await http().get('/api/v1/health/ready').expect(200);
    expect(res.body.data.status).toBe('ok');
    expect(res.body.data.info.mongodb.status).toBe('up');
    expect(res.body.data.info.redis.status).toBe('up');
  });

  it('returns the error shape for unknown routes in the requested language', async () => {
    const en = await http().get('/api/v1/nope').set('Accept-Language', 'en').expect(404);
    expect(en.body).toEqual({
      success: false,
      error: { code: 'ROUTE_NOT_FOUND', message: 'The requested endpoint does not exist.', details: [] },
      requestId: en.headers['x-request-id'],
    });
    const ar = await http().get('/api/v1/nope').set('Accept-Language', 'ar').expect(404);
    expect(ar.body.error.message).toBe('المسار المطلوب غير موجود.');
    expect(ar.headers['content-language']).toBe('ar');
  });

  it('reuses a well-formed incoming request id and replaces a malformed one', async () => {
    const good = await http().get('/api/v1/nope').set('X-Request-Id', 'req-12345678').expect(404);
    expect(good.body.requestId).toBe('req-12345678');
    const bad = await http().get('/api/v1/nope').set('X-Request-Id', 'bad id!').expect(404);
    expect(bad.body.requestId).not.toBe('bad id!');
  });

  it('never leaks internals for unexpected errors', async () => {
    const res = await http().get('/api/v1/probe/boom').expect(500);
    expect(res.body.error.code).toBe('INTERNAL_ERROR');
    expect(JSON.stringify(res.body)).not.toMatch(/hunter2|stack|at .*\.ts/);
  });

  it('maps domain errors to their code and status', async () => {
    const res = await http().get('/api/v1/probe/domain').expect(404);
    expect(res.body.error.code).toBe('RESOURCE_NOT_FOUND');
  });

  it('rejects malformed JSON with INVALID_JSON', async () => {
    const res = await http()
      .post('/api/v1/probe/validate')
      .set('Content-Type', 'application/json')
      .send('{"name":')
      .expect(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
  });

  it('validates with whitelist and reports localized per-field details', async () => {
    const res = await http()
      .post('/api/v1/probe/validate')
      .set('Accept-Language', 'ar')
      .send({ name: 5, qty: 0, extra: true })
      .expect(422);
    expect(res.body.error.code).toBe('VALIDATION_FAILED');
    const byField = Object.fromEntries(
      res.body.error.details.map((d: { field: string; rule: string; message: string }) => [d.field, d]),
    );
    expect(byField.name.rule).toBe('isString');
    expect(byField.qty.rule).toBe('min');
    expect(byField.extra.rule).toBe('whitelistValidation');
    expect(byField.name.message).toBe('الحقل name يجب أن يكون نصًا.');

    const okRes = await http().post('/api/v1/probe/validate').send({ name: 'a', qty: 2 }).expect(201);
    expect(okRes.body.data).toEqual({ name: 'a', qty: 2 });
  });

  it('paginates with meta and enforces the configured maximum page size', async () => {
    const res = await http().get('/api/v1/probe/list?page=2&limit=20').expect(200);
    expect(res.body.meta).toEqual({ page: 2, limit: 20, total: 41, totalPages: 3 });
    const tooBig = await http().get('/api/v1/probe/list?limit=101').expect(422);
    expect(tooBig.body.error.details[0]).toMatchObject({ field: 'limit', rule: 'max' });
    await http().get('/api/v1/probe/list?page=0').expect(422);
  });

  it('rate-limits a stricter profile and reports retry seconds', async () => {
    await http().get('/api/v1/probe/otp-limited').expect(200);
    await http().get('/api/v1/probe/otp-limited').expect(200);
    const res = await http().get('/api/v1/probe/otp-limited').set('Accept-Language', 'en').expect(429);
    expect(res.body.error.code).toBe('RATE_LIMITED');
    expect(res.body.error.message).toMatch(/try again in \d+ seconds/);
    expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
  });

  it('sends CORS only for configured origins and security headers', async () => {
    const allowed = await http().get('/api/v1/health').set('Origin', 'http://localhost:3001');
    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:3001');
    expect(allowed.headers['access-control-allow-credentials']).toBe('true');
    const denied = await http().get('/api/v1/health').set('Origin', 'http://evil.test');
    expect(denied.headers['access-control-allow-origin']).toBeUndefined();
    expect(allowed.headers['x-content-type-options']).toBe('nosniff');
  });

  it('serves separate customer and admin OpenAPI documents', async () => {
    const customer = await http().get('/docs/customer.json').expect(200);
    const admin = await http().get('/docs/admin.json').expect(200);
    expect(customer.body.info.title).toContain('Customer');
    expect(admin.body.info.title).toContain('Admin');
    expect(Object.keys(customer.body.paths)).toContain('/api/v1/health');
  });
});

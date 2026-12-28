import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Redis } from 'ioredis';
import request from 'supertest';

const C = '/api/v1/customer';

/** The test client connects from 127.0.0.1, which plays the Cloudflare/reverse-proxy address. */
describe('Cloudflare client IP mode (e2e)', () => {
  let app: INestApplication;
  let redis: Redis;
  const otp = (n: number) => request(app.getHttpServer()).post(`${C}/auth/otp/request`).send({ phone: `07912000${String(n).padStart(2, '0')}` });

  beforeAll(async () => {
    // Read when the modules load, so they must be set before the dynamic imports below.
    process.env.TRUSTED_PROXY_MODE = 'cloudflare';
    process.env.TRUSTED_PROXY_CIDRS = '127.0.0.1/32,::1/128';
    const { AppModule } = await import('../src/app.module.js');
    const { configureApp } = await import('../src/configure-app.js');
    redis = new Redis(process.env.REDIS_URL!);
    await redis.flushdb();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ bodyParser: false });
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    await redis.quit();
    delete process.env.TRUSTED_PROXY_MODE;
    delete process.env.TRUSTED_PROXY_CIDRS;
  });

  it('limits each CF-Connecting-IP separately when the request comes from the trusted proxy address', async () => {
    await otp(1).set('CF-Connecting-IP', '203.0.113.1').expect(200);
    await otp(2).set('CF-Connecting-IP', '203.0.113.1').expect(200);
    const blocked = await otp(3).set('CF-Connecting-IP', '203.0.113.1').expect(429);
    expect(blocked.body.error.code).toBe('RATE_LIMITED');
    // Another visitor behind the same proxy is not affected.
    await otp(4).set('CF-Connecting-IP', '203.0.113.2').expect(200);
  });

  it('still ignores X-Forwarded-For', async () => {
    await redis.flushdb();
    await otp(5).set('CF-Connecting-IP', '203.0.113.9').set('X-Forwarded-For', '1.1.1.1').expect(200);
    await otp(6).set('CF-Connecting-IP', '203.0.113.9').set('X-Forwarded-For', '2.2.2.2').expect(200);
    await otp(7).set('CF-Connecting-IP', '203.0.113.9').set('X-Forwarded-For', '3.3.3.3').expect(429);
  });
});

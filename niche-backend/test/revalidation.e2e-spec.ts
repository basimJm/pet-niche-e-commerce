import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { INestApplication } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { Redis } from 'ioredis';
import type { Connection } from 'mongoose';
import sharp from 'sharp';
import request from 'supertest';

const A = '/api/v1/admin';
// secret-scan:allow test fixture, not a real secret
const SECRET = 'revalidate-secret-for-tests-0000';

interface Received {
  secret: string | undefined;
  method: string | undefined;
  body: string;
}

describe('frontend revalidation (e2e)', () => {
  let app: INestApplication;
  let db: Connection;
  let redis: Redis;
  let receiver: Server;
  let adminToken: string;
  const received: Received[] = [];
  /** Statuses the fake storefront answers with, in order; 200 once the list is used up. */
  const answers: number[] = [];
  const http = () => request(app.getHttpServer());
  const admin = (r: request.Test) => r.set('Authorization', `Bearer ${adminToken}`);

  const until = async (check: () => boolean | Promise<boolean>, what: string) => {
    for (let i = 0; i < 100; i++) {
      if (await check()) return;
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error(`timed out waiting for ${what}`);
  };
  const reset = async () => {
    received.length = 0;
    answers.length = 0;
    await db.collection('outbox_events').deleteMany({ type: 'frontend.revalidate' });
  };

  beforeAll(async () => {
    receiver = createServer((req: IncomingMessage, res) => {
      let body = '';
      req.on('data', (chunk: Buffer) => (body += chunk.toString()));
      req.on('end', () => {
        received.push({ secret: req.headers['x-revalidate-secret'] as string | undefined, method: req.method, body });
        const status = answers.shift() ?? 200;
        res.writeHead(status, { 'content-type': 'application/json' });
        res.end(JSON.stringify(status === 200 ? { revalidated: true } : { error: 'no' }));
      });
    });
    await new Promise<void>((resolve) => receiver.listen(0, '127.0.0.1', resolve));
    const port = (receiver.address() as { port: number }).port;
    // Read when the config module loads, so set before anything from src/ is imported (hence the dynamic imports).
    Object.assign(process.env, { REVALIDATE_URL: `http://127.0.0.1:${port}/api/revalidate`, REVALIDATE_SECRET: SECRET, REVALIDATE_MAX_ATTEMPTS: '3', REVALIDATE_TIMEOUT_MS: '1000' });
    const { AdminAuthService } = await import('../src/admins/application/admin-auth.service.js');
    const { AppModule } = await import('../src/app.module.js');
    const { configureApp } = await import('../src/configure-app.js');
    redis = new Redis(process.env.REDIS_URL!);
    await redis.flushdb();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ bodyParser: false });
    configureApp(app);
    await app.init();
    db = app.get<Connection>(getConnectionToken());
    for (const name of ['admins', 'categories', 'products', 'media', 'suppliers', 'banners', 'pages', 'outbox_events']) await db.collection(name).deleteMany({});
    await app.get(AdminAuthService).ensureAdmin('boss@example.test', 'a-long-password-1', 'Boss');
    adminToken = (await http().post(`${A}/auth/login`).send({ email: 'boss@example.test', password: 'a-long-password-1' }).expect(200)).body.data.accessToken;
  });

  afterAll(async () => {
    await app.close();
    await redis.quit();
    await new Promise((resolve) => receiver.close(resolve));
    for (const key of ['REVALIDATE_URL', 'REVALIDATE_SECRET', 'REVALIDATE_MAX_ATTEMPTS', 'REVALIDATE_TIMEOUT_MS']) delete process.env[key];
  });

  beforeEach(reset);

  const upload = async () => {
    const png = await sharp({ create: { width: 400, height: 400, channels: 3, background: '#336699' } }).png().toBuffer();
    return (await admin(http().post(`${A}/media`)).attach('file', png, 'a.png').expect(201)).body.data.id as string;
  };

  it('calls the storefront once with the secret header and no body after a page changes', async () => {
    await admin(http().put(`${A}/pages/about`)).send({ title: { ar: 'عن', en: 'About' }, content: { ar: 'نص', en: 'Text' }, isPublished: true }).expect(200);
    await until(() => received.length > 0, 'the revalidation call');
    expect(received[0]).toEqual({ secret: SECRET, method: 'POST', body: '' });
    await until(async () => (await db.collection('outbox_events').countDocuments({ type: 'frontend.revalidate', status: 'processed' })) === 1, 'the event to be processed');
  });

  it('is triggered by category, banner and product changes', async () => {
    const category = await admin(http().post(`${A}/categories`)).send({ name: { ar: 'محافظ', en: 'Wallets' }, description: { ar: 'و', en: 'w' } }).expect(201);
    await until(() => received.length >= 1, 'category revalidation');
    received.length = 0;
    await admin(http().post(`${A}/banners`)).send({ imageId: await upload(), title: { ar: 'عنوان', en: 'Title' }, isActive: true, sortOrder: 1 }).expect(201);
    await until(() => received.length >= 1, 'banner revalidation');
    received.length = 0;
    const supplierId = (await admin(http().post(`${A}/suppliers`)).send({ name: 'S', phone: '+962791234567' }).expect(201)).body.data.id;
    await admin(http().post(`${A}/products`)).send({
      name: { ar: 'محفظة', en: 'Wallet' }, description: { ar: 'وصف', en: 'Desc' }, price: 10000, categoryId: category.body.data.id, supplierId, supplierCost: 4000,
      seo: { title: { ar: 'ع', en: 'T' }, description: { ar: 'و', en: 'D' }, keywords: { ar: [], en: [] } }, mediaIds: [await upload()], variants: [{ quantity: 5 }], status: 'active',
    }).expect(201);
    await until(() => received.length >= 1, 'product revalidation');
  });

  it('does not make the admin request wait for the storefront and retries a failed call', async () => {
    answers.push(503, 403);
    const started = Date.now();
    await admin(http().put(`${A}/pages/faq`)).send({ title: { ar: 'أسئلة', en: 'FAQ' }, content: { ar: 'نص', en: 'Text' }, isPublished: true }).expect(200);
    expect(Date.now() - started).toBeLessThan(1000);
    await until(() => received.length >= 3, 'two failures and the retry');
    await until(async () => (await db.collection('outbox_events').countDocuments({ type: 'frontend.revalidate', status: 'processed' })) === 1, 'the event to be processed');
  });

  it('marks the event failed after REVALIDATE_MAX_ATTEMPTS without leaking the secret', async () => {
    answers.push(403, 403, 403);
    await admin(http().put(`${A}/pages/terms`)).send({ title: { ar: 'شروط', en: 'Terms' }, content: { ar: 'نص', en: 'Text' }, isPublished: true }).expect(200);
    await until(async () => (await db.collection('outbox_events').countDocuments({ type: 'frontend.revalidate', status: 'failed' })) === 1, 'the event to be failed');
    const event = await db.collection('outbox_events').findOne({ type: 'frontend.revalidate', status: 'failed' });
    expect(event?.lastError).toContain('403');
    expect(JSON.stringify(event)).not.toContain(SECRET);
  });
});

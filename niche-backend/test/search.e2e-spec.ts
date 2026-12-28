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
import { SearchEngine } from '../src/search/application/search-engine.js';
import { SearchReconciler } from '../src/search/application/search-reconciler.js';
import { SearchIndexer } from '../src/search/application/search-indexer.js';
import { ProductService } from '../src/products/application/product.service.js';
import { AppError } from '../src/shared/domain/app-error.js';
import { Mailer } from '../src/shared/application/mailer.js';
import type { LogMailer } from '../src/shared/infrastructure/mail/log-mailer.js';

const A = '/api/v1/admin';
const C = '/api/v1/customer';
const PRIVATE = ['supplierCost', 'supplierId', 'quantity', 'notes', 'sale_price', 'keywords'];

describe('search (e2e, real Typesense)', () => {
  let app: INestApplication;
  let db: Connection;
  let redis: Redis;
  let token: string;
  let supplierId: string;
  let categoryId: string;
  let png: Buffer;
  const ids: Record<string, string> = {};
  const http = () => request(app.getHttpServer());
  const admin = (r: request.Test) => r.set('Authorization', `Bearer ${token}`);
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

  const seo = (en: string[], ar: string[]) => ({
    title: { ar: 'ع', en: 'T' },
    description: { ar: 'و', en: 'D' },
    keywords: { ar, en },
  });

  async function product(key: string, body: Record<string, unknown>) {
    const imageId = (await admin(http().post(`${A}/media`)).attach('file', png, 'a.png').expect(201)).body.data.id;
    const res = await admin(http().post(`${A}/products`))
      .send({
        description: { ar: 'وصف', en: 'Desc' },
        categoryId,
        supplierId,
        supplierCost: 100,
        seo: seo([], []),
        mediaIds: [imageId],
        variants: [{ quantity: 5 }],
        status: 'active',
        ...body,
      })
      ;
    if (res.status !== 201) throw new Error(JSON.stringify(res.body));
    ids[key] = res.body.data.id;
  }

  /** Index updates run through the queue, so wait until the expectation holds. */
  async function eventually(check: () => Promise<boolean>, ms = 15000) {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      if (await check()) return;
      await sleep(200);
    }
    throw new Error('condition not met in time');
  }

  const names = async (query: string) => {
    const res = await http().get(`${C}/search`).query({ q: query });
    return res.status === 200 ? (res.body.data as { name: { en: string } }[]).map((p) => p.name.en) : [];
  };

  // The route limiter itself is covered in foundation.e2e-spec; this suite sends many searches from one IP.
  beforeEach(async () => {
    const keys = await redis.keys('rl:*');
    if (keys.length) await redis.del(...keys);
  });

  beforeAll(async () => {
    redis = new Redis(process.env.REDIS_URL!);
    await redis.flushdb();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ bodyParser: false });
    configureApp(app);
    await app.init();
    db = app.get<Connection>(getConnectionToken());
    for (const name of ['admins', 'customers', 'addresses', 'refresh_tokens', 'categories', 'products', 'media', 'suppliers', 'search_terms_daily', 'recent_searches', 'outbox_events', 'settings', 'cities', 'areas']) {
      await db.collection(name).deleteMany({});
    }
    supplierId = (await db.collection('suppliers').insertOne({ name: 'Acme' })).insertedId.toString();
    await app.get(AdminAuthService).ensureAdmin('boss@example.test', 'a-long-password-1', 'Boss');
    token = (await http().post(`${A}/auth/login`).send({ email: 'boss@example.test', password: 'a-long-password-1' }).expect(200)).body.data.accessToken;
    categoryId = (await admin(http().post(`${A}/categories`)).send({ name: { ar: 'محافظ', en: 'Wallets' }, description: { ar: 'و', en: 'w' } }).expect(201)).body.data.id;
    png = await sharp({ create: { width: 800, height: 400, channels: 3, background: '#336699' } }).png().toBuffer();
    // Start from an empty index so earlier runs cannot leak in.
    const blank = await app.get(SearchEngine).beginRebuild();
    await blank.commit();

    await product('wallet', { name: { ar: 'محفظة جلد', en: 'Leather Wallet' }, price: 10000, seo: seo(['billfold'], ['جزدان']) });
    await product('bag', { name: { ar: 'حقيبة يد', en: 'Hand Bag' }, price: 30000, discount: { type: 'fixed', value: 5000 } });
    await product('sold', { name: { ar: 'حزام', en: 'Belt Sold' }, price: 5000, status: 'out_of_stock', variants: [{ quantity: 0 }] });
    await product('draft', { name: { ar: 'مسودة', en: 'Secret Draft Wallet' }, price: 1000, status: 'draft' });
    await eventually(async () => (await names('wallet')).length === 1 && (await names('belt')).length === 1);
  });

  afterAll(async () => {
    await app.close();
    await redis.quit();
  });

  it('finds products in English and Arabic, including by keyword and with typos', async () => {
    expect(await names('wallet')).toEqual(['Leather Wallet']);
    expect(await names('محفظه')).toEqual(['Leather Wallet']);
    expect(await names('محفظة')).toEqual(['Leather Wallet']);
    expect(await names('billfold')).toEqual(['Leather Wallet']);
    expect(await names('جزدان')).toEqual(['Leather Wallet']);
    expect(await names('walet')).toEqual(['Leather Wallet']);
    expect(await names('hand bag')).toEqual(['Hand Bag']);
  });

  it('never returns drafts or private fields', async () => {
    expect(await names('secret')).toEqual([]);
    const res = await http().get(`${C}/search`).query({ q: 'wallet' }).expect(200);
    const body = JSON.stringify(res.body);
    for (const key of PRIVATE) expect(body).not.toContain(key);
    expect(res.body.meta.total).toBe(1);
  });

  it('sorts by price', async () => {
    await product('pricey', { name: { ar: 'محفظة غالية', en: 'Fancy Wallet' }, price: 90000 });
    await eventually(async () => (await names('fancy')).length === 1);
    const asc = await http().get(`${C}/search`).query({ q: 'محفظة', sort: 'price' }).expect(200);
    const desc = await http().get(`${C}/search`).query({ q: 'محفظة', sort: '-price' }).expect(200);
    const order = (r: request.Response) => r.body.data.map((p: { name: { en: string } }) => p.name.en);
    expect(order(desc)).toHaveLength(2);
    expect(order(asc)).toEqual([...order(desc)].reverse());
    expect(order(desc)[0]).toBe('Fancy Wallet');
    await admin(http().patch(`${A}/products/${ids.pricey}/status`)).send({ status: 'archived' }).expect(200);
    await eventually(async () => (await names('fancy')).length === 0);
  });

  it('filters', async () => {
    const cheap = await http().get(`${C}/search`).query({ q: 'wallet', maxPrice: 5000 }).expect(200);
    expect(cheap.body.data).toHaveLength(0);
    const ok = await http().get(`${C}/search`).query({ q: 'wallet', minPrice: 9000, maxPrice: 11000 }).expect(200);
    expect(ok.body.data).toHaveLength(1);
    const out = await http().get(`${C}/search`).query({ q: 'belt', availability: 'out_of_stock' }).expect(200);
    expect(out.body.data).toHaveLength(1);
    const none = await http().get(`${C}/search`).query({ q: 'belt', availability: 'in_stock' }).expect(200);
    expect(none.body.data).toHaveLength(0);
    // The bag costs 30000 with a 5000 fixed discount, so its sale price is 25000.
    const sale = await http().get(`${C}/search`).query({ q: 'bag', minPrice: 24000, maxPrice: 26000 }).expect(200);
    expect(sale.body.data).toHaveLength(1);
    await http().get(`${C}/search`).query({ q: 'bag', sort: 'bogus' }).expect(422);
    const wrongCategory = await http().get(`${C}/search`).query({ q: 'wallet', categoryId: new Types.ObjectId().toString() }).expect(200);
    expect(wrongCategory.body.data).toHaveLength(0);
  });

  it('rejects queries that are too short or too long', async () => {
    const short = await http().get(`${C}/search`).query({ q: 'a' }).expect(422);
    expect(short.body.error.code).toBe('VALIDATION_FAILED');
    await http().get(`${C}/search`).query({ q: 'x'.repeat(101) }).expect(422);
    await http().get(`${C}/search`).expect(422);
  });

  it('autocompletes by prefix', async () => {
    const res = await http().get(`${C}/search/suggestions`).query({ q: 'leat' }).expect(200);
    expect(res.body.data.map((p: { name: { en: string } }) => p.name.en)).toEqual(['Leather Wallet']);
    expect(Object.keys(res.body.data[0]).sort()).toEqual(['id', 'name', 'slug']);
    const ar = await http().get(`${C}/search/suggestions`).query({ q: 'حقيب' }).expect(200);
    expect(ar.body.data).toHaveLength(1);
    const short = await http().get(`${C}/search/suggestions`).query({ q: 'l' }).expect(200);
    expect(short.body.data).toEqual([]);
  });

  it('keeps the index in sync when products change', async () => {
    await admin(http().patch(`${A}/products/${ids.wallet}/status`)).send({ status: 'draft' }).expect(200);
    await eventually(async () => (await names('wallet')).length === 0);
    await admin(http().patch(`${A}/products/${ids.wallet}/status`)).send({ status: 'active' }).expect(200);
    await eventually(async () => (await names('wallet')).length === 1);
    await admin(http().patch(`${A}/products/${ids.wallet}`)).send({ name: { ar: 'محفظة جلد', en: 'Renamed Purse' } }).expect(200);
    await eventually(async () => (await names('renamed')).length === 1);
    expect(await names('leather')).toEqual([]);
  });

  it('heals a lost sync through reconcile', async () => {
    await db.collection('products').updateOne({ _id: new Types.ObjectId(ids.sold) }, { $set: { name: { ar: 'حزام', en: 'Silent Belt' }, updatedAt: new Date() } });
    expect(await names('silent')).toEqual([]);
    const result = await app.get(SearchReconciler).reconcile();
    expect(result).toMatchObject({ outdated: 1, missing: 0, extra: 0, fixed: 1 });
    expect(await names('silent')).toEqual(['Silent Belt']);
  });

  it('records popular and recent searches (recent only for signed-in customers)', async () => {
    await db.collection('search_terms_daily').deleteMany({});
    await db.collection('recent_searches').deleteMany({});
    await http().get(`${C}/search`).query({ q: 'bag' }).expect(200);
    await http().get(`${C}/search`).query({ q: 'bag' }).expect(200);
    await http().get(`${C}/search`).query({ q: 'nothing-matches-this' }).expect(200);
    const popular = await http().get(`${C}/search/popular`).expect(200);
    expect(popular.body.data).toEqual(['bag']);
    await http().get(`${C}/search/recent`).expect(401);

    const city = await db.collection('cities').insertOne({ name: { ar: 'عمّان', en: 'Amman' }, isActive: true });
    const area = await db.collection('areas').insertOne({ cityId: city.insertedId, name: { ar: 'عبدون', en: 'Abdoun' }, deliveryFee: 200, isActive: true });
    await http().post(`${C}/auth/otp/request`).send({ phone: '0791234567' }).expect(200);
    const verified = await http().post(`${C}/auth/otp/verify`).send({ phone: '0791234567', code: '123456' }).expect(200);
    const reg = await http()
      .post(`${C}/auth/register/complete`)
      .send({
        registrationToken: verified.body.data.registrationToken,
        firstName: 'Omar',
        lastName: 'Haddad',
        address: { cityId: city.insertedId.toString(), areaId: area.insertedId.toString(), street: 'Main St' },
      })
      .expect(201);
    const auth = { Authorization: `Bearer ${reg.body.data.accessToken}` };
    await http().get(`${C}/search`).set(auth).query({ q: 'Hand Bag' }).expect(200);
    await http().get(`${C}/search`).set(auth).query({ q: 'renamed' }).expect(200);
    const recent = await http().get(`${C}/search/recent`).set(auth).expect(200);
    expect(recent.body.data.map((r: { query: string }) => r.query)).toEqual(['renamed', 'Hand Bag']);
    await http().delete(`${C}/search/recent/${recent.body.data[0].id}`).set(auth).expect(200);
    await http().delete(`${C}/search/recent/${recent.body.data[0].id}`).set(auth).expect(404);
    await http().delete(`${C}/search/recent`).set(auth).expect(200);
    expect((await http().get(`${C}/search/recent`).set(auth).expect(200)).body.data).toEqual([]);
    expect(await db.collection('recent_searches').countDocuments()).toBe(0);
  });

  it('suggests popular searches when nothing matches', async () => {
    const res = await http().get(`${C}/search`).query({ q: 'zzzzqqqq' }).expect(200);
    expect(res.body.data).toEqual([]);
    expect(Array.isArray(res.body.meta.popularSearches)).toBe(true);
  });

  describe('admin', () => {
    it('requires an admin token', async () => {
      await http().get(`${A}/search/status`).expect(401);
      await http().post(`${A}/search/reindex`).expect(401);
    });

    it('reports status and runs a full reindex that drops stale documents', async () => {
      await eventually(async () => (await admin(http().get(`${A}/search/status`))).body.data.sync.pendingEvents === 0 && (await admin(http().get(`${A}/search/status`))).body.data.sync.inFlightEvents === 0);
      const status = await admin(http().get(`${A}/search/status`)).expect(200);
      expect(status.body.data).toMatchObject({ engine: 'up', publishedProducts: 3, indexedDocuments: 3, inSync: true });
      await app.get(SearchEngine).upsert({
        id: new Types.ObjectId().toString(), name_ar: 'x', name_en: 'ghost', description_ar: '', description_en: '', keywords_ar: [], keywords_en: [],
        category_id: categoryId, sale_price: 1, in_stock: true, is_recommended: false, rating_avg: 0, rating_count: 0, created_at: 1,
      });
      expect(await names('ghost')).toEqual([]);
      await admin(http().post(`${A}/search/reindex`)).expect(202);
      await eventually(async () => {
        const s = await admin(http().get(`${A}/search/status`));
        return s.body.data.indexedDocuments === 3;
      });
      expect((await admin(http().post(`${A}/search/reconcile`)).expect(201)).body.data).toMatchObject({ missing: 0, extra: 0 });
    });
  });

  describe('when the search engine is down', () => {
    it('returns SEARCH_UNAVAILABLE for search while the catalog keeps working', async () => {
      const engine = app.get(SearchEngine) as unknown as { client: { collections: () => never } };
      const original = engine.client.collections;
      const failing = (() => {
        throw new Error('connect ECONNREFUSED');
      }) as never;
      engine.client.collections = failing;
      try {
        const res = await http().get(`${C}/search`).query({ q: 'wallet' }).expect(503);
        expect(res.body.error.code).toBe('SEARCH_UNAVAILABLE');
        expect(JSON.stringify(res.body)).not.toContain('ECONNREFUSED');
        await http().get(`${C}/products`).expect(200);
        const status = await admin(http().get(`${A}/search/status`)).expect(200);
        expect(status.body.data.engine).toBe('down');
      } finally {
        engine.client.collections = original;
      }
    });
  });
  describe('sync with the database', () => {
    const engineOf = () => app.get(SearchEngine) as unknown as { client: { collections: () => never }; upsert: SearchEngine['upsert'] };
    const priceIn = async (q: string, min: number, max: number) =>
      (await http().get(`${C}/search`).query({ q, minPrice: min, maxPrice: max })).body.data?.length === 1;
    const unprocessed = (id: string) => db.collection('outbox_events').countDocuments({ aggregateId: id, status: { $ne: 'processed' } });
    const breakEngine = () => {
      const engine = engineOf();
      const original = engine.client.collections;
      engine.client.collections = (() => {
        throw new Error('connect ECONNREFUSED');
      }) as never;
      return () => {
        engine.client.collections = original;
      };
    };

    it('keeps changes pending while Typesense is down and applies them after recovery; pages read MongoDB', async () => {
      await product('down', { name: { ar: 'ساعة', en: 'Outage Watch' }, price: 10000 });
      await eventually(async () => (await names('outage')).length === 1);
      const restore = breakEngine();
      try {
        await admin(http().patch(`${A}/products/${ids.down}`)).send({ price: 20000 }).expect(200);
        await sleep(1500);
        // The product page and checkout data come from MongoDB: the new price is visible although search is down.
        const page = await http().get(`${C}/products/${ids.down}`).expect(200);
        expect(page.body.data.salePrice).toBe(20000);
        expect((await http().get(`${C}/search`).query({ q: 'outage' })).status).toBe(503);
        expect(await unprocessed(ids.down)).toBeGreaterThan(0);
      } finally {
        restore();
      }
      await eventually(async () => priceIn('outage', 19000, 21000));
      await eventually(async () => (await unprocessed(ids.down)) === 0);
    });

    it('syncs stock changes', async () => {
      await product('stock', { name: { ar: 'خاتم', en: 'Stock Ring' }, price: 4000, variants: [{ quantity: 3 }] });
      await eventually(async () => (await names('stock ring')).length === 1);
      const variantId = (await db.collection('products').findOne({ _id: new Types.ObjectId(ids.stock) }))!.variants[0]._id.toString();
      await admin(http().patch(`${A}/products/${ids.stock}/variants/${variantId}`)).send({ quantity: 0 }).expect(200);
      await eventually(async () => (await http().get(`${C}/search`).query({ q: 'stock ring', availability: 'out_of_stock' })).body.data?.length === 1);
      await admin(http().patch(`${A}/products/${ids.stock}/variants/${variantId}`)).send({ quantity: 4 }).expect(200);
      await eventually(async () => (await http().get(`${C}/search`).query({ q: 'stock ring', availability: 'in_stock' })).body.data?.length === 1);
    });

    it('re-syncs the price exactly when a discount starts and ends', async () => {
      await product('disc', { name: { ar: 'سوار', en: 'Discount Bracelet' }, price: 10000 });
      await eventually(async () => (await names('bracelet')).length === 1);
      const startsAt = new Date(Date.now() + 2000).toISOString();
      const endsAt = new Date(Date.now() + 5000).toISOString();
      await admin(http().patch(`${A}/products/${ids.disc}`)).send({ discount: { type: 'fixed', value: 1000, startsAt, endsAt } }).expect(200);
      await sleep(600);
      expect(await priceIn('bracelet', 9500, 10500)).toBe(true);
      await eventually(async () => priceIn('bracelet', 8500, 9500), 6000);
      await eventually(async () => priceIn('bracelet', 9500, 10500), 6000);
    });

    it('does not lose edits made while a full reindex is running', async () => {
      await product('race', { name: { ar: 'قلم', en: 'Race Pen' }, price: 1000 });
      await eventually(async () => (await names('race pen')).length === 1);
      const products = app.get(ProductService);
      const original = products.publishedBatch.bind(products);
      let edited = false;
      products.publishedBatch = (async (...args: Parameters<typeof original>) => {
        const batch = await original(...args);
        if (!edited) {
          edited = true;
          await admin(http().patch(`${A}/products/${ids.race}`)).send({ price: 7000 }).expect(200);
        }
        return batch;
      }) as typeof original;
      try {
        await app.get(SearchIndexer).reindexAll();
      } finally {
        products.publishedBatch = original;
      }
      expect(edited).toBe(true);
      await eventually(async () => priceIn('race pen', 6500, 7500));
    });

    it('reconcile repairs missing, outdated and extra documents', async () => {
      await eventually(async () => (await admin(http().get(`${A}/search/status`))).body.data.sync.pendingEvents === 0);
      const engine = app.get(SearchEngine);
      await engine.remove(ids.stock);
      const ghost = new Types.ObjectId().toString();
      await engine.upsert({
        id: ghost, name_ar: 'x', name_en: 'phantom', description_ar: '', description_en: '', keywords_ar: [], keywords_en: [],
        category_id: categoryId, sale_price: 1, in_stock: true, is_recommended: false, rating_avg: 0, rating_count: 0, created_at: 1,
      });
      await db.collection('products').updateOne({ _id: new Types.ObjectId(ids.race) }, { $set: { price: 1500 } });
      const result = await app.get(SearchReconciler).reconcile();
      expect(result).toMatchObject({ missing: 1, extra: 1, outdated: 1, fixed: 3 });
      expect(await names('phantom')).toEqual([]);
      expect(await names('stock ring')).toEqual(['Stock Ring']);
      expect(await priceIn('race pen', 1400, 1600)).toBe(true);
      expect(await app.get(SearchReconciler).lastResult()).toMatchObject({ fixed: 3 });
    });

    it('marks events failed and emails the admin when every retry fails, then recovers', async () => {
      await redis.del('search:alert:throttle');
      const mailer = app.get(Mailer) as unknown as LogMailer;
      mailer.sent.length = 0;
      const engine = engineOf();
      const original = engine.upsert.bind(engine);
      engine.upsert = (async () => {
        throw new AppError('SEARCH_UNAVAILABLE');
      }) as SearchEngine['upsert'];
      try {
        await admin(http().patch(`${A}/products/${ids.race}`)).send({ price: 8000 }).expect(200);
        await eventually(async () => mailer.sent.length > 0);
        expect(mailer.sent[0]).toMatchObject({ to: 'ops@example.test' });
        expect(mailer.sent[0]!.subject).toContain('Search sync');
        await eventually(async () => (await db.collection('outbox_events').countDocuments({ aggregateId: ids.race, status: 'failed' })) > 0);
        const health = await http().get('/api/v1/health/ready').expect(200);
        expect(health.body.data.searchSync).toMatchObject({ status: 'degraded' });
      } finally {
        engine.upsert = original;
      }
      await eventually(async () => priceIn('race pen', 7500, 8500), 20000);
      await eventually(async () => (await unprocessed(ids.race)) === 0);
    });

    it('exposes sync status in the health check', async () => {
      await eventually(async () => (await http().get('/api/v1/health/ready')).body.data?.searchSync?.status === 'ok', 20000);
      const res = await http().get('/api/v1/health/ready').expect(200);
      expect(res.body.data.searchSync).toMatchObject({ engine: 'up', pendingEvents: 0, failedEvents: 0 });
    });
  });
});

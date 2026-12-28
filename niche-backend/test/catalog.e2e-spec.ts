import { randomBytes } from 'node:crypto';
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
const PRIVATE = ['supplierCost', 'supplierId', 'quantity', 'notes', 'unownedSince', 'owner'];

describe('locations, catalog and media (e2e)', () => {
  let app: INestApplication;
  let db: Connection;
  let redis: Redis;
  let token: string;
  let supplierId: string;
  const http = () => request(app.getHttpServer());
  const admin = (r: request.Test) => r.set('Authorization', `Bearer ${token}`);

  const png = (color: string) =>
    sharp({ create: { width: 800, height: 400, channels: 3, background: color } }).png().toBuffer();

  async function upload(buffer: Buffer, filename = 'a.png') {
    const res = await admin(http().post(`${A}/media`)).attach('file', buffer, filename).expect(201);
    return res.body.data as { id: string; urls: Record<string, string> };
  }

  const seo = {
    title: { ar: 'عنوان', en: 'Title' },
    description: { ar: 'وصف', en: 'Description' },
    keywords: { ar: ['محفظة'], en: ['wallet'] },
  };

  async function createProduct(overrides: Record<string, unknown> = {}) {
    const category = (await admin(http().post(`${A}/categories`)).send({
      name: { ar: 'محافظ', en: `Wallets ${new Types.ObjectId().toString()}` },
      description: { ar: 'و', en: 'w' },
    }).expect(201)).body.data;
    const image = await upload(await png('#336699'));
    const res = await admin(http().post(`${A}/products`)).send({
      name: { ar: 'محفظة جلد', en: 'Leather Wallet' },
      description: { ar: 'وصف', en: 'Desc' },
      categoryId: category.id,
      price: 10000,
      supplierCost: 6000,
      supplierId,
      seo,
      mediaIds: [image.id],
      variants: [{ sku: 'W-1', size: 'M', quantity: 5 }],
      ...overrides,
    });
    return { res, category, image };
  }

  beforeAll(async () => {
    redis = new Redis(process.env.REDIS_URL!);
    await redis.flushdb();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ bodyParser: false });
    configureApp(app);
    await app.init();
    db = app.get<Connection>(getConnectionToken());
    for (const name of ['admins', 'refresh_tokens', 'cities', 'areas', 'categories', 'products', 'media', 'suppliers', 'addresses']) {
      await db.collection(name).deleteMany({});
    }
    supplierId = (await db.collection('suppliers').insertOne({ name: 'Acme' })).insertedId.toString();
    await app.get(AdminAuthService).ensureAdmin('boss@example.test', 'a-long-password-1', 'Boss');
    const login = await http().post(`${A}/auth/login`).send({ email: 'boss@example.test', password: 'a-long-password-1' }).expect(200);
    token = login.body.data.accessToken;
  });

  afterAll(async () => {
    await app.close();
    await redis.quit();
  });

  it('requires an admin token for admin catalog routes', async () => {
    await http().get(`${A}/products`).expect(401);
    await http().post(`${A}/media`).expect(401);
  });

  describe('locations', () => {
    it('manages cities and areas, and protects used ones', async () => {
      const city = (await admin(http().post(`${A}/locations/cities`)).send({ name: { ar: 'عمّان', en: 'Amman' } }).expect(201)).body.data;
      const area = (await admin(http().post(`${A}/locations/areas`)).send({
        cityId: city.id, name: { ar: 'عبدون', en: 'Abdoun' }, deliveryFee: 2000,
      }).expect(201)).body.data;
      expect(area.deliveryFee).toBe(2000);

      const del = await admin(http().delete(`${A}/locations/cities/${city.id}`)).expect(409);
      expect(del.body.error.code).toBe('RESOURCE_IN_USE');

      await admin(http().patch(`${A}/locations/areas/${area.id}`)).send({ isActive: false }).expect(200);
      expect((await admin(http().get(`${A}/locations/cities`)).expect(200)).body.data).toHaveLength(1);
      expect((await admin(http().get(`${A}/locations/cities/${city.id}`)).expect(200)).body.data.id).toBe(city.id);
      await admin(http().patch(`${A}/locations/cities/${city.id}`)).send({ sortOrder: 3 }).expect(200);
      expect((await admin(http().get(`${A}/locations/areas`)).expect(200)).body.data).toHaveLength(1);
      expect((await admin(http().get(`${A}/locations/areas/${area.id}`)).expect(200)).body.data.id).toBe(area.id);
      const cities = await http().get(`${C}/locations/cities`).expect(200);
      expect(cities.body.data).toHaveLength(1);
      const areas = await http().get(`${C}/locations/cities/${city.id}/areas`).expect(200);
      expect(areas.body.data).toHaveLength(0);

      await admin(http().delete(`${A}/locations/areas/${area.id}`)).expect(200);
      await admin(http().delete(`${A}/locations/cities/${city.id}`)).expect(200);
    });
  });

  describe('media', () => {
    it('stores optimized sizes, replaces under new keys, and deletes', async () => {
      const first = await upload(await png('#ff0000'));
      expect(Object.keys(first.urls)).toEqual(['thumb', 'medium', 'large']);
      const thumb = await http().get(new URL(first.urls.thumb!).pathname).expect(200);
      expect(thumb.headers['cross-origin-resource-policy']).toBe('cross-origin');
      expect(thumb.headers['content-type']).toBe('image/webp');

      const replaced = (await admin(http().put(`${A}/media/${first.id}/file`)).attach('file', await png('#00ff00'), 'b.png').expect(200)).body.data;
      expect(replaced.id).toBe(first.id);
      expect(replaced.urls.thumb).not.toBe(first.urls.thumb);
      await http().get(new URL(first.urls.thumb!).pathname).expect(404);
      await http().get(new URL(replaced.urls.thumb).pathname).expect(200);

      expect((await admin(http().get(`${A}/media/${first.id}`)).expect(200)).body.data.id).toBe(first.id);
      expect((await admin(http().get(`${A}/media`)).expect(200)).body.data.map((m: { id: string }) => m.id)).toContain(first.id);

      await admin(http().delete(`${A}/media/${first.id}`)).expect(200);
      await http().get(new URL(replaced.urls.thumb).pathname).expect(404);
      await admin(http().get(`${A}/media/${first.id}`)).expect(404);
    });

    it('rejects a file by its real content even when named like an image', async () => {
      const res = await admin(http().post(`${A}/media`)).attach('file', Buffer.from('%PDF-1.4 not an image'), 'evil.png').expect(415);
      expect(res.body.error.code).toBe('UNSUPPORTED_MEDIA_TYPE');
    });

    it('rejects oversized images', async () => {
      const big = await sharp(randomBytes(3000 * 3000 * 3), { raw: { width: 3000, height: 3000, channels: 3 } }).png().toBuffer();
      expect(big.length).toBeGreaterThan(Number(process.env.MEDIA_MAX_IMAGE_BYTES ?? 5 * 1024 * 1024));
      const res = await admin(http().post(`${A}/media`)).attach('file', big, 'big.png').expect(413);
      expect(res.body.error.code).toBe('PAYLOAD_TOO_LARGE');
    });
  });

  describe('products', () => {
    it('refuses to publish an incomplete product and lists what is missing', async () => {
      const { res } = await createProduct({ supplierId: undefined, status: 'active' });
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('PRODUCT_INCOMPLETE');
      expect(res.body.error.details.map((d: { field: string }) => d.field)).toContain('supplierId');
    });

    it('rejects an unknown supplier and invalid discounts', async () => {
      const unknown = await createProduct({ supplierId: new Types.ObjectId().toString() });
      expect(unknown.res.status).toBe(422);
      expect(unknown.res.body.error.code).toBe('CATALOG_REFERENCE_INVALID');
      const bad = await createProduct({ discount: { type: 'percentage', value: 100 } });
      expect(bad.res.status).toBe(422);
    });

    it('serves customers only active and out-of-stock products, with no private fields', async () => {
      const { res: draft } = await createProduct({ name: { ar: 'مسودة', en: 'Hidden Draft' } });
      expect(draft.status).toBe(201);
      const { res: live } = await createProduct({ name: { ar: 'نشط', en: 'Live Wallet' }, status: 'active' });
      expect(live.status).toBe(201);
      const liveId = live.body.data.id;
      const adminView = JSON.stringify(live.body);
      expect(adminView).toContain('supplierCost');

      const list = await http().get(`${C}/products`).expect(200);
      const names = list.body.data.map((p: { name: { en: string } }) => p.name.en);
      expect(names).toContain('Live Wallet');
      expect(names).not.toContain('Hidden Draft');
      const detail = await http().get(`${C}/products/${liveId}`).expect(200);
      const related = await http().get(`${C}/products/${liveId}/related`).expect(200);
      const arrivals = await http().get(`${C}/products/new-arrivals`).expect(200);
      const cats = await http().get(`${C}/categories`).expect(200);
      for (const body of [list.body, detail.body, related.body, arrivals.body, cats.body]) {
        const text = JSON.stringify(body);
        for (const field of PRIVATE) expect(text).not.toContain(`"${field}"`);
        expect(text).not.toContain(supplierId);
      }
      expect(detail.body.data.inStock).toBe(true);
      await http().get(`${C}/products/${draft.body.data.id}`).expect(404);
    });

    it('lists published slugs with their update time for the sitemap, and nothing else', async () => {
      const draft = (await createProduct({ name: { ar: 'مسودة٢', en: 'Sitemap Draft' } })).res.body.data;
      const res = await http().get(`${C}/sitemap/products`).expect(200);
      expect(res.body.meta).toMatchObject({ page: 1, limit: 5000 });
      const slugs = res.body.data.map((p: { slug: string }) => p.slug);
      expect(slugs).not.toContain(draft.slug);
      expect(slugs.length).toBeGreaterThan(0);
      expect(slugs).toEqual([...slugs].sort());
      for (const entry of res.body.data) expect(Object.keys(entry).sort()).toEqual(['slug', 'updatedAt']);
      expect(res.body.meta.total).toBe(slugs.length);
      await http().get(`${C}/sitemap/products?limit=1`).expect(200).expect((r) => expect(r.body.data).toHaveLength(1));
      await http().get(`${C}/sitemap/products?limit=5001`).expect(422);
    });

    it('filters and sorts by the effective sale price', async () => {
      const cheap = await createProduct({ name: { ar: 'ر', en: 'Cheap' }, price: 4000, status: 'active' });
      const discounted = await createProduct({
        name: { ar: 'خ', en: 'Discounted' }, price: 12000, status: 'active', discount: { type: 'percentage', value: 50 },
      });
      expect(cheap.res.status).toBe(201);
      expect(discounted.res.status).toBe(201);
      expect(discounted.res.body.data.salePrice).toBe(6000);

      const range = await http().get(`${C}/products?minPrice=5000&maxPrice=7000`).expect(200);
      expect(range.body.data.map((p: { name: { en: string } }) => p.name.en)).toEqual(['Discounted']);
      expect(range.body.data[0]).toMatchObject({ price: 12000, salePrice: 6000 });
      const sorted = await http().get(`${C}/products?sort=price&categoryId=${cheap.category.id}`).expect(200);
      expect(sorted.body.meta.total).toBe(1);
      const byPrice = await http().get(`${C}/products?sort=price`).expect(200);
      const prices = byPrice.body.data.map((p: { salePrice: number }) => p.salePrice);
      expect(prices).toEqual([...prices].sort((x: number, y: number) => x - y));
    });

    it('hides out-of-stock quantities but flags availability', async () => {
      const { res } = await createProduct({ name: { ar: 'م', en: 'Sold Out' }, status: 'out_of_stock', variants: [{ quantity: 0 }] });
      expect(res.status).toBe(201);
      const detail = await http().get(`${C}/products/${res.body.data.slug}`).expect(200);
      expect(detail.body.data.inStock).toBe(false);
      const only = await http().get(`${C}/products?availability=out_of_stock`).expect(200);
      expect(only.body.data.map((p: { name: { en: string } }) => p.name.en)).toContain('Sold Out');
    });

    it('enforces unique slugs, variants rules and deletion rules', async () => {
      const { res, image } = await createProduct({ name: { ar: 'ف', en: 'Variant Test' }, slug: 'variant-test' });
      const id = res.body.data.id;
      const dup = await createProduct({ slug: 'variant-test' });
      expect(dup.res.status).toBe(409);
      expect(dup.res.body.error.code).toBe('SLUG_ALREADY_EXISTS');

      const added = await admin(http().post(`${A}/products/${id}/variants`)).send({ size: 'L', quantity: 2 }).expect(201);
      const variantId = added.body.data.variants.at(-1).id;
      await admin(http().patch(`${A}/products/${id}/variants/${variantId}`)).send({ quantity: 9 }).expect(200);
      await admin(http().delete(`${A}/products/${id}/variants/${variantId}`)).expect(200);

      await admin(http().delete(`${A}/media/${image.id}`)).expect(409);
      await admin(http().patch(`${A}/products/${id}/status`)).send({ status: 'active' }).expect(200);
      const inUse = await admin(http().delete(`${A}/products/${id}`)).expect(409);
      expect(inUse.body.error.code).toBe('RESOURCE_IN_USE');
      await admin(http().patch(`${A}/products/${id}/status`)).send({ status: 'draft' }).expect(200);
      await admin(http().delete(`${A}/products/${id}`)).expect(200);
    });

    it('refuses to delete a category that still has products', async () => {
      const { res, category } = await createProduct({ name: { ar: 'ك', en: 'Keeps Category' } });
      expect(res.status).toBe(201);
      const r = await admin(http().delete(`${A}/categories/${category.id}`)).expect(409);
      expect(r.body.error.code).toBe('RESOURCE_IN_USE');
      expect((await admin(http().get(`${A}/products/${res.body.data.id}`)).expect(200)).body.data.id).toBe(res.body.data.id);
      expect((await admin(http().get(`${A}/products`)).expect(200)).body.data.length).toBeGreaterThan(0);
      expect((await admin(http().get(`${A}/categories`)).expect(200)).body.data.length).toBeGreaterThan(0);
      expect((await admin(http().get(`${A}/categories/${category.id}`)).expect(200)).body.data.id).toBe(category.id);
      await admin(http().patch(`${A}/categories/${category.id}`)).send({ sortOrder: 4 }).expect(200);
      const spare = (await admin(http().post(`${A}/categories`)).send({ name: { ar: 'ز', en: `Spare ${new Types.ObjectId().toString()}` }, description: { ar: 'و', en: 'w' } }).expect(201)).body.data;
      await admin(http().delete(`${A}/categories/${spare.id}`)).expect(200);
    });

    it('validates input with the whitelist', async () => {
      const res = await admin(http().post(`${A}/products`)).send({ name: 'x', hack: true }).expect(422);
      expect(res.body.error.code).toBe('VALIDATION_FAILED');
    });
  });
});

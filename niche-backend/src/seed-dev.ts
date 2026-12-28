/**
 * Development seed. Fills an empty dev database with realistic data by driving the real HTTP API
 * in-process, so every record passes the same validation and business rules as production traffic.
 * It refuses to run when NODE_ENV is production. It is idempotent: a seeded database is left untouched,
 * and a half-filled one (a failed earlier run) is refused so it can be dropped and re-seeded.
 */
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { getConnectionToken } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';
import sharp from 'sharp';
import { AdminAuthService } from './admins/application/admin-auth.service.js';
import { AppModule } from './app.module.js';
import { configureApp } from './configure-app.js';
import { assertSeedAllowed, seedDecision } from './seed-guard.js';
import { AppConfig, AppConfigModule } from './shared/config/app-config.module.js';

@Module({ imports: [AppConfigModule] })
class SeedGuardModule {}

// Checked before any config parsing so the refusal is explicit even when production env validation would also fail.
assertSeedAllowed({ NODE_ENV: process.env.NODE_ENV ?? '' }, true);
const guard = await NestFactory.createApplicationContext(SeedGuardModule, { logger: ['error'] });
const config = guard.get(AppConfig);
assertSeedAllowed({ NODE_ENV: config.get('NODE_ENV') }, config.get('OTP_FIXED_CODE_ENABLED'));
const fixedCode = config.get('OTP_FIXED_CODE');
const adminEmail = config.get('ADMIN_SEED_EMAIL');
const adminPassword = config.get('ADMIN_SEED_PASSWORD');
if (!adminEmail || !adminPassword) throw new Error('ADMIN_SEED_EMAIL and ADMIN_SEED_PASSWORD must be set');
await guard.close();

type Json = Record<string, any>;
const ar = (en: string, arabic: string) => ({ ar: arabic, en });

const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false, logger: ['error', 'warn'] });
configureApp(app);
await app.listen(0, '127.0.0.1');
const base = `${await app.getUrl()}/api/v1`;
const db = app.get<Connection>(getConnectionToken());

try {
  const count = (name: string) => db.collection(name).countDocuments();
  const decision = seedDecision({
    products: await count('products'),
    orders: await count('orders'),
    other: (await Promise.all(['cities', 'areas', 'suppliers', 'categories', 'banners', 'pages'].map(count))).reduce((sum, n) => sum + n, 0),
  });
  if (decision === 'skip') {
    console.log('The database is already seeded; nothing changed. Drop it to re-seed.');
    process.exit(0);
  }
  if (decision === 'dirty') throw new Error('The database has partial data from a failed seed. Drop it and run the seed again.');
  await app.get(AdminAuthService).ensureAdmin(adminEmail, adminPassword, 'Owner');

  let adminToken = '';
  async function call(method: string, path: string, opts: { token?: string; body?: unknown; form?: FormData; headers?: Record<string, string>; expect?: number } = {}): Promise<Json> {
    const headers: Record<string, string> = { ...opts.headers };
    if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
    if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
    const send = () => fetch(`${base}${path}`, { method, headers, body: opts.form ?? (opts.body === undefined ? undefined : JSON.stringify(opts.body)) });
    let res = await send();
    // Rate limits apply to the seed like any client: wait for the window to reopen instead of bypassing them.
    for (let attempt = 0; res.status === 429 && attempt < 5; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, (Number(res.headers.get('retry-after')) || 15) * 1000 + 500));
      res = await send();
    }
    const json = (await res.json()) as Json;
    if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${JSON.stringify(json.error ?? json)}`);
    return json;
  }
  const admin = (method: string, path: string, body?: unknown) => call(method, path, { token: adminToken, body });

  adminToken = (await call('POST', '/admin/auth/login', { body: { email: adminEmail, password: adminPassword } })).data.accessToken;

  const imageIds: string[] = [];
  const palette = ['#3b6ea5', '#a5563b', '#3ba56e', '#8a3ba5', '#a59a3b', '#3ba5a1'];
  async function upload(index: number): Promise<string> {
    const png = await sharp({ create: { width: 800, height: 800, channels: 3, background: palette[index % palette.length]! } }).png().toBuffer();
    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(png)], { type: 'image/png' }), `seed-${index}.png`);
    return (await call('POST', '/admin/media', { token: adminToken, form })).data.id as string;
  }

  // Locations: Jordan cities with areas and delivery fees (fils).
  const cityData: { name: [string, string]; areas: [string, string, number][] }[] = [
    { name: ['Amman', 'عمّان'], areas: [['Abdoun', 'عبدون', 2000], ['Jabal Amman', 'جبل عمّان', 2000], ['Khalda', 'خلدا', 2500], ['Marj Al Hamam', 'مرج الحمام', 3000]] },
    { name: ['Zarqa', 'الزرقاء'], areas: [['Zarqa Center', 'وسط الزرقاء', 3000], ['Russeifa', 'الرصيفة', 3000]] },
    { name: ['Irbid', 'إربد'], areas: [['Irbid Center', 'وسط إربد', 3500], ['Hakama', 'الحكمة', 3500]] },
    { name: ['Aqaba', 'العقبة'], areas: [['Aqaba Center', 'وسط العقبة', 5000]] },
    { name: ['Salt', 'السلط'], areas: [['Salt Center', 'وسط السلط', 3000]] },
  ];
  const areas: { cityId: string; areaId: string; fee: number }[] = [];
  for (const [i, city] of cityData.entries()) {
    const cityId = (await admin('POST', '/admin/locations/cities', { name: ar(city.name[0], city.name[1]), sortOrder: i })).data.id as string;
    for (const [en, arabic, fee] of city.areas) {
      areas.push({ cityId, areaId: (await admin('POST', '/admin/locations/areas', { cityId, name: ar(en, arabic), deliveryFee: fee })).data.id, fee });
    }
  }

  const supplierIds: string[] = [];
  for (const s of [
    { name: 'Al Noor Trading', company: 'Al Noor Co.', contactPerson: 'Khaled', phone: '+962790000001', whatsapp: '+962790000001', email: 'noor@supplier.test' },
    { name: 'Petra Wholesale', company: 'Petra Ltd.', contactPerson: 'Rana', phone: '+962790000002', whatsapp: '+962790000002' },
    { name: 'Gulf Gadgets', contactPerson: 'Samer', phone: '+962790000003' },
  ]) supplierIds.push((await admin('POST', '/admin/suppliers', s)).data.id);

  const companyIds: string[] = [];
  for (const name of ['Fast Delivery', 'Jo Express']) {
    const id = (await admin('POST', '/admin/delivery-companies', { name, phone: '+962790000010' })).data.id as string;
    for (const a of areas) await admin('PUT', `/admin/delivery-companies/${id}/zone-costs/${a.areaId}`, { cost: Math.max(1000, a.fee - 500) });
    companyIds.push(id);
  }

  const categoryIds: string[] = [];
  for (const [i, c] of [
    ['Wallets', 'محافظ'], ['Bags', 'حقائب'], ['Watches', 'ساعات'], ['Accessories', 'إكسسوارات'],
  ].entries()) {
    categoryIds.push((await admin('POST', '/admin/categories', { name: ar(c![0]!, c![1]!), description: ar(`${c![0]} collection`, `تشكيلة ${c![1]}`), sortOrder: i, imageId: await upload(i) })).data.id);
  }

  const seo = (en: string, arabic: string) => ({ title: ar(en, arabic), description: ar(`Buy ${en}`, `اشتر ${arabic}`), keywords: { ar: [arabic], en: [en.toLowerCase()] } });
  const productDefs = [
    { en: 'Leather Wallet', ar: 'محفظة جلد', cat: 0, sup: 0, price: 15000, cost: 8000, rec: true, variants: [{ color: ['Black', 'أسود', '#111111'], quantity: 20 }, { color: ['Brown', 'بني', '#6b4423'], quantity: 15 }] },
    { en: 'Card Holder', ar: 'حامل بطاقات', cat: 0, sup: 0, price: 7000, cost: 3000, variants: [{ quantity: 40 }] },
    { en: 'Travel Backpack', ar: 'حقيبة سفر', cat: 1, sup: 1, price: 38000, cost: 22000, rec: true, discount: { type: 'percentage', value: 15 }, variants: [{ size: 'M', quantity: 12 }, { size: 'L', quantity: 8 }] },
    { en: 'Tote Bag', ar: 'حقيبة يد', cat: 1, sup: 1, price: 24000, cost: 13000, variants: [{ color: ['Beige', 'بيج', '#d9c9a3'], quantity: 10 }] },
    { en: 'Classic Watch', ar: 'ساعة كلاسيكية', cat: 2, sup: 2, price: 62000, cost: 38000, discount: { type: 'fixed', value: 5000 }, variants: [{ color: ['Silver', 'فضي', '#c0c0c0'], quantity: 9 }, { color: ['Gold', 'ذهبي', '#d4af37'], quantity: 6 }] },
    { en: 'Sport Watch', ar: 'ساعة رياضية', cat: 2, sup: 2, price: 45000, cost: 27000, variants: [{ quantity: 14 }] },
    { en: 'Sunglasses', ar: 'نظارات شمسية', cat: 3, sup: 0, price: 18000, cost: 9000, variants: [{ quantity: 25 }] },
    { en: 'Leather Belt', ar: 'حزام جلد', cat: 3, sup: 1, price: 12000, cost: 6000, rec: true, variants: [{ size: '95', quantity: 18 }, { size: '105', quantity: 18 }] },
    { en: 'Slim Wallet', ar: 'محفظة نحيفة', cat: 0, sup: 0, price: 9500, cost: 4500, discount: { type: 'percentage', value: 10 }, variants: [{ color: ['Navy', 'كحلي', '#1f2a44'], quantity: 30 }] },
    { en: 'Coin Purse', ar: 'محفظة نقود', cat: 0, sup: 1, price: 5000, cost: 2000, variants: [{ quantity: 22 }] },
    { en: 'Laptop Bag', ar: 'حقيبة لابتوب', cat: 1, sup: 1, price: 42000, cost: 25000, rec: true, variants: [{ size: '14"', quantity: 10 }, { size: '16"', quantity: 7 }] },
    { en: 'Crossbody Bag', ar: 'حقيبة كتف', cat: 1, sup: 1, price: 29000, cost: 15000, discount: { type: 'fixed', value: 3000 }, variants: [{ color: ['Olive', 'زيتوني', '#6b7a3a'], quantity: 11 }] },
    { en: 'Minimal Watch', ar: 'ساعة بسيطة', cat: 2, sup: 2, price: 52000, cost: 30000, variants: [{ color: ['Black', 'أسود', '#111111'], quantity: 13 }] },
    { en: 'Smart Band', ar: 'سوار ذكي', cat: 2, sup: 2, price: 33000, cost: 19000, rec: true, variants: [{ quantity: 35 }] },
    { en: 'Silk Scarf', ar: 'وشاح حرير', cat: 3, sup: 1, price: 14000, cost: 7000, variants: [{ quantity: 16 }] },
    { en: 'Sold Out Keychain', ar: 'ميدالية نفدت', cat: 3, sup: 0, price: 2500, cost: 800, variants: [{ quantity: 0 }] },
    { en: 'Draft Scarf', ar: 'وشاح مسودة', cat: 3, sup: 1, price: 9000, cost: 4000, status: 'draft', variants: [{ quantity: 5 }] },
  ];
  const products: { id: string; supplierIdx: number; variants: { id: string }[] }[] = [];
  for (const [i, p] of productDefs.entries()) {
    const gallery = [await upload(i), await upload(i + 1)];
    imageIds.push(...gallery);
    const created = await admin('POST', '/admin/products', {
      name: ar(p.en, p.ar),
      description: ar(`${p.en}: durable and well made.`, `${p.ar}: متينة ومصنوعة بعناية.`),
      categoryId: categoryIds[p.cat],
      supplierId: supplierIds[p.sup],
      price: p.price,
      supplierCost: p.cost,
      isRecommended: p.rec ?? false,
      discount: p.discount,
      seo: seo(p.en, p.ar),
      mediaIds: gallery,
      status: p.status ?? 'active',
      variants: p.variants.map((v: Json) => ({ size: v.size, quantity: v.quantity, color: v.color ? { name: ar(v.color[0], v.color[1]), hex: v.color[2] } : undefined })),
    });
    products.push({ id: created.data.id, supplierIdx: p.sup, variants: created.data.variants });
  }

  // Customers sign in with the fixed OTP code, exactly like the real flow.
  const customers: { token: string; addressId: string; phone: string }[] = [];
  const names: [string, string][] = [['Layla', 'Haddad'], ['Omar', 'Nasser'], ['Sara', 'Khoury'], ['Yazan', 'Saleh'], ['Dana', 'Qasem']];
  for (const [i, [firstName, lastName]] of names.entries()) {
    const phone = `+96279900000${i + 1}`;
    await call('POST', '/customer/auth/otp/request', { body: { phone } });
    const verified = await call('POST', '/customer/auth/otp/verify', { body: { phone, code: fixedCode } });
    const a = areas[i % areas.length]!;
    const done = await call('POST', '/customer/auth/register/complete', {
      body: { registrationToken: verified.data.registrationToken, firstName, lastName, address: { cityId: a.cityId, areaId: a.areaId, street: `Street ${i + 1}, Building ${10 + i}` } },
    });
    const token = done.data.accessToken as string;
    const addressId = (await call('GET', '/customer/addresses', { token })).data[0].id as string;
    customers.push({ token, addressId, phone });
  }

  let key = 0;
  async function placeOrder(customerIdx: number, productIdx: number, quantity = 1): Promise<string> {
    const c = customers[customerIdx]!;
    const p = products[productIdx]!;
    const res = await call('POST', '/customer/orders', {
      token: c.token,
      headers: { 'Idempotency-Key': `seed-${++key}` },
      body: { addressId: c.addressId, buyNow: { productId: p.id, variantId: p.variants[0]!.id, quantity } },
    });
    return res.data.id as string;
  }
  const move = (id: string, body: Json) => admin('POST', `/admin/orders/${id}/transition`, body);
  const advanceTo = async (id: string, steps: number) => {
    // 1 CONFIRMED, 2 SUPPLIER_ASSIGNED, 3 accepted, 4 preparing, 5 ready, 6 DELIVERY_ASSIGNED, 7 SHIPPED, 8 ON_DELIVERY
    if (steps >= 1) await move(id, { to: 'CONFIRMED' });
    if (steps >= 2) await move(id, { to: 'SUPPLIER_ASSIGNED' });
    if (steps >= 3) {
      const supplierId = (await admin('GET', `/admin/orders/${id}`)).data.suppliers[0].supplierId;
      for (const [n, status] of (['ACCEPTED', 'PREPARING', 'READY'] as const).entries()) if (steps >= 3 + n) await admin('PATCH', `/admin/orders/${id}/suppliers/${supplierId}`, { status });
    }
    if (steps >= 6) await move(id, { to: 'DELIVERY_ASSIGNED', companyId: companyIds[0], cost: 1500 });
    if (steps >= 7) await move(id, { to: 'SHIPPED' });
    if (steps >= 8) await move(id, { to: 'ON_DELIVERY', personName: 'Sami', personPhone: '+962790000020' });
  };

  const states: Record<string, string> = {};
  const record = (name: string, id: string) => (states[name] = id);

  record('NEW', await placeOrder(0, 0));
  { const id = await placeOrder(1, 1); await advanceTo(id, 1); record('CONFIRMED', id); }
  { const id = await placeOrder(2, 2); await advanceTo(id, 2); record('SUPPLIER_ASSIGNED', id); }
  { const id = await placeOrder(3, 3); await advanceTo(id, 3); record('SUPPLIER_ACCEPTED', id); }
  { const id = await placeOrder(4, 4); await advanceTo(id, 4); record('PREPARING', id); }
  { const id = await placeOrder(0, 5); await advanceTo(id, 5); record('READY_FOR_PICKUP', id); }
  { const id = await placeOrder(1, 6); await advanceTo(id, 6); record('DELIVERY_ASSIGNED', id); }
  { const id = await placeOrder(2, 7); await advanceTo(id, 7); record('SHIPPED', id); }
  { const id = await placeOrder(3, 0); await advanceTo(id, 8); record('ON_DELIVERY', id); }
  { const id = await placeOrder(4, 1, 2); await advanceTo(id, 8); await move(id, { to: 'DELIVERED' }); record('DELIVERED', id); }
  { const id = await placeOrder(0, 2); await advanceTo(id, 1); await move(id, { to: 'CANCELLED', reason: 'Customer asked to cancel' }); record('CANCELLED', id); }
  { const id = await placeOrder(1, 3); await move(id, { to: 'REJECTED', reason: 'Address could not be verified' }); record('REJECTED', id); }
  { const id = await placeOrder(2, 4); await advanceTo(id, 8); await move(id, { to: 'DELIVERY_FAILED', cost: 1500, reason: 'Customer did not answer' }); record('DELIVERY_FAILED', id); }
  { const id = await placeOrder(3, 5); await advanceTo(id, 8); await move(id, { to: 'DELIVERY_FAILED', cost: 1500, reason: 'Customer did not answer' }); await move(id, { to: 'RETURNED', restock: true, reason: 'Failed twice' }); record('RETURNED', id); }
  {
    const id = await placeOrder(4, 6);
    await advanceTo(id, 8);
    await move(id, { to: 'DELIVERED' });
    await admin('POST', `/admin/orders/${id}/refunds`, { amount: 5000, note: 'Partial refund for a defect' });
    await move(id, { to: 'REFUNDED', reason: 'Refund issued' });
    record('REFUNDED', id);
  }

  // Reviews, a cart left behind, and a wishlist entry.
  await call('PUT', `/customer/products/${products[0]!.id}/reviews/me`, { token: customers[0]!.token, body: { rating: 5, comment: 'Excellent quality.' } });
  await call('PUT', `/customer/products/${products[0]!.id}/reviews/me`, { token: customers[1]!.token, body: { rating: 4, comment: 'Good value.' } });
  await call('PUT', `/customer/products/${products[4]!.id}/reviews/me`, { token: customers[2]!.token, body: { rating: 3 } });
  await call('POST', '/customer/cart/items', { token: customers[0]!.token, body: { productId: products[7]!.id, variantId: products[7]!.variants[0]!.id, quantity: 2 } });
  await call('POST', '/customer/wishlist', { token: customers[1]!.token, body: { productId: products[4]!.id } });

  for (const [i, b] of [
    { en: 'Summer collection', ar: 'تشكيلة الصيف', link: '/categories/watches' },
    { en: 'New arrivals', ar: 'وصل حديثًا', link: '/products?sort=-createdAt' },
  ].entries()) {
    await admin('POST', '/admin/banners', {
      title: ar(b.en, b.ar), subtitle: ar('Limited time', 'لفترة محدودة'), imageId: await upload(i + 2),
      ctaLabel: ar('Shop now', 'تسوق الآن'), ctaLink: b.link, sortOrder: i,
    });
  }

  const pageText = (en: string, arabic: string) => ({ title: ar(en, arabic), content: ar(`# ${en}\n\nPlaceholder text to be replaced by the store.`, `# ${arabic}\n\nنص مؤقت يستبدله المتجر.`), isPublished: true });
  for (const [slug, en, arabic] of [
    ['contact', 'Contact us', 'اتصل بنا'], ['about', 'About us', 'من نحن'], ['faq', 'FAQ', 'الأسئلة الشائعة'],
    ['shipping-policy', 'Shipping policy', 'سياسة الشحن'], ['return-policy', 'Return policy', 'سياسة الإرجاع'],
    ['privacy', 'Privacy policy', 'سياسة الخصوصية'], ['terms', 'Terms of use', 'الشروط والأحكام'],
  ] as const) await admin('PUT', `/admin/pages/${slug}`, pageText(en, arabic));

  const finalStates = Object.fromEntries(
    await Promise.all(Object.entries(states).map(async ([name, id]) => [name, (await admin('GET', `/admin/orders/${id}`)).data.status] as const)),
  );
  console.log(`Seeded: ${areas.length} areas, ${supplierIds.length} suppliers, ${companyIds.length} delivery companies, ${categoryIds.length} categories, ${products.length} products, ${customers.length} customers.`);
  console.log('Orders by status:', JSON.stringify(finalStates));
  console.log(`Admin: ${adminEmail}   Customers: ${customers.map((c) => c.phone).join(', ')} (OTP ${fixedCode})`);
} finally {
  await app.close();
}

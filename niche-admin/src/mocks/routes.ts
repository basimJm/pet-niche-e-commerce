import { createMockFetch, failure, ok, page, route, type MockContext, type MockRoute, type MockScenario } from '@niche/api-client/mocks';
import type { AdminComponents } from '@niche/api-client';
import { cards, charts, deliveryBalance, deliverySettlements, range, report, supplierPayables } from './reports';
import { correct, missingFields, orderPage, refund, shipment, supplierStep, switchSupplier, transition, validation, type Body } from './orders';
import { ADMIN, MOCK_PASSWORD, createStore, imageMedia, iso, type Store } from './seed';

type S = AdminComponents['schemas'];
type Item = { id: string };

export const ACCESS_TOKEN = 'mock-access-token';
const COOKIE = 'admin_rt=mock-refresh';

const notFound = () => failure(404, 'RESOURCE_NOT_FOUND', 'The requested item was not found.');
const inUse = (message = 'This item is still in use.') => failure(409, 'RESOURCE_IN_USE', message);
const textOf = (value: unknown) => {
  const localized = value as { ar: string; en: string };
  return `${localized.ar} ${localized.en}`;
};

/** Sorts by `sort=-key,key2` using the value of each key; localized objects compare by their English text. */
function sorted<T>(items: T[], sort: string | null, fallback: string): T[] {
  const keys = (sort ?? fallback).split(',');
  const value = (item: T, key: string) => {
    const raw = (item as Record<string, unknown>)[key];
    return typeof raw === 'object' && raw !== null ? (raw as { en: string }).en : (raw as string | number);
  };
  return [...items].sort((a, b) => {
    for (const key of keys) {
      const name = key.replace(/^-/, '');
      const [x, y] = [value(a, name), value(b, name)];
      if (x !== y) return (x > y ? 1 : -1) * (key.startsWith('-') ? -1 : 1);
    }
    return 0;
  });
}

const paged = (items: unknown[], { query }: MockContext) => page(items, Number(query.get('page') ?? 1), Number(query.get('limit') ?? 20));

/** A paginated response whose `meta` carries extra fields (the pending balances of finance lists). */
const pagedWith = async (items: unknown[], context: MockContext, extra: object) => {
  const json = (await paged(items, context).json()) as { meta: object };
  return Response.json({ ...json, meta: { ...json.meta, ...extra } });
};
const flag = (value: string | null) => (value === null ? null : value === 'true');

interface Resource<T extends Item> {
  path: string;
  prefix: string;
  items: () => T[];
  /** Search text, and extra filters on the query. */
  matches?: (item: T, query: URLSearchParams) => boolean;
  searchOf?: (item: T) => string;
  sort: string;
  required: string[];
  build: (body: Body, id: string) => T;
  patch?: (item: T, body: Body) => Response | void;
  guardDelete?: (item: T) => Response | null;
  detail?: (item: T) => unknown;
}

/** List, create, read, update and delete for one collection, backed by the store arrays. */
function crud<T extends Item>(store: Store, spec: Resource<T>): MockRoute[] {
  const find = (id: string) => spec.items().find((item) => item.id === id);
  return [
    route('GET', spec.path, (context) => {
      const search = (context.query.get('search') ?? '').toLowerCase();
      const rows = spec.items()
        .filter((item) => !search || (spec.searchOf?.(item) ?? JSON.stringify(item)).toLowerCase().includes(search))
        .filter((item) => (spec.matches ? spec.matches(item, context.query) : true))
        .filter((item) => {
          const active = flag(context.query.get('isActive'));
          return active === null || (item as unknown as { isActive: boolean }).isActive === active;
        });
      return paged(sorted(rows, context.query.get('sort'), spec.sort), context);
    }),
    route('POST', spec.path, async ({ body }) => {
      const data = await read(body);
      const problems = missingFields(data, spec.required);
      if (problems.length) return validation(problems);
      const created = spec.build(data, `${spec.prefix}-${(store.sequence += 1)}`);
      spec.items().unshift(created);
      return json201(created);
    }),
    route('GET', `${spec.path}/:id`, ({ params }) => {
      const item = find(params.id as string);
      return item ? ok(spec.detail ? spec.detail(item) : item) : notFound();
    }),
    route('PATCH', `${spec.path}/:id`, async ({ params, body }) => {
      const item = find(params.id as string);
      if (!item) return notFound();
      const data = await read(body);
      const result = spec.patch ? spec.patch(item, data) : Object.assign(item, data);
      return result instanceof Response ? result : ok(item);
    }),
    route('DELETE', `${spec.path}/:id`, ({ params }) => {
      const item = find(params.id as string);
      if (!item) return notFound();
      const blocked = spec.guardDelete?.(item) ?? null;
      if (blocked) return blocked;
      spec.items().splice(spec.items().indexOf(item), 1);
      return ok({ id: item.id, deleted: true });
    }),
  ];
}

const json201 = (data: unknown) => {
  const response = ok(data);
  return new Response(response.body, { status: 201, headers: response.headers });
};

const slugify = (value: string) => value.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function salePrice(price: number, discount: Body | null | undefined) {
  if (!discount) return { salePrice: price, discountActive: false };
  const cut = discount.type === 'percentage' ? Math.round((price * discount.value) / 100) : discount.value;
  return { salePrice: Math.max(0, price - cut), discountActive: true };
}

function resolveMedia(store: Store, ids: string[] = []) {
  return ids.map((id) => store.media.find((m) => m.id === id)).filter((m): m is NonNullable<typeof m> => Boolean(m)) as S['MediaView'][];
}

const incomplete = (product: S['AdminProduct']) => {
  const details = [
    ...(product.supplierId ? [] : [{ field: 'supplierId', rule: 'required', message: 'A supplier is required to publish.' }]),
    ...(product.mediaIds.length ? [] : [{ field: 'mediaIds', rule: 'required', message: 'At least one image is required.' }]),
  ];
  return details.length ? failure(422, 'PRODUCT_INCOMPLETE', 'The product is not complete enough to publish.', details) : null;
};

function catalogRoutes(store: Store): MockRoute[] {
  const refs = (body: Body) => {
    if (body.categoryId !== undefined && !store.categories.some((c) => c.id === body.categoryId)) return 'categoryId';
    if (body.supplierId && !store.suppliers.some((s) => s.id === body.supplierId)) return 'supplierId';
    if (body.mediaIds && resolveMedia(store, body.mediaIds).length !== body.mediaIds.length) return 'mediaIds';
    return null;
  };
  const refreshProduct = (product: S['AdminProduct']) => {
    Object.assign(product, salePrice(product.price, product.discount), { images: resolveMedia(store, product.mediaIds), totalQuantity: product.variants.reduce((sum, v) => sum + v.quantity, 0), updatedAt: iso(0) });
    const wanted = product.discount ? { ...product.discount, startsAt: product.discount.startsAt ?? null, endsAt: product.discount.endsAt ?? null } : null;
    product.discount = wanted;
    return product;
  };
  const badReference = (bad: string) =>
    failure(422, 'CATALOG_REFERENCE_INVALID', 'A referenced item does not exist.', [{ field: bad, rule: 'reference', message: `${bad} is not valid.` }]);
  const withVariantIds = (product: S['AdminProduct'], variants: Body[]) =>
    variants.map((v) => ({ id: `variant-${product.id}-${(store.sequence += 1)}`, sku: v.sku ?? null, color: v.color ?? null, size: v.size ?? null, quantity: v.available ?? v.quantity ?? 0, available: v.available ?? v.quantity ?? 0, reserved: 0, imageIds: v.imageIds ?? [] }));

  return [
    ...crud<S['AdminCategory']>(store, {
      path: '/admin/categories', prefix: 'category', items: () => store.categories, searchOf: (c) => textOf(c.name), sort: 'sortOrder', required: ['name', 'description'],
      build: (b, id) => ({
        id, slug: b.slug ?? slugify(b.name.en), name: b.name, description: b.description, imageId: b.imageId ?? null, image: (resolveMedia(store, b.imageId ? [b.imageId] : [])[0] ?? null) as S['AdminCategory']['image'],
        sortOrder: b.sortOrder ?? 0, isActive: b.isActive ?? true, createdAt: iso(0), updatedAt: iso(0),
      }),
      patch: (item, b) => {
        if (b.slug && store.categories.some((c) => c.slug === b.slug && c.id !== item.id)) return failure(409, 'SLUG_ALREADY_EXISTS', 'That slug is already used.', [{ field: 'slug', rule: 'unique', message: 'Slug already used.' }]);
        Object.assign(item, b, { updatedAt: iso(0), image: resolveMedia(store, b.imageId ? [b.imageId] : [item.imageId ?? ''])[0] ?? null });
      },
      guardDelete: (item) => (store.products.some((p) => p.categoryId === item.id) ? inUse('Products still use this category.') : null),
    }),
    route('GET', '/admin/products', (context) => {
      const { query } = context;
      const search = (query.get('search') ?? '').toLowerCase();
      const rows = store.products
        .filter((p) => !search || `${textOf(p.name)} ${p.slug}`.toLowerCase().includes(search))
        .filter((p) => !query.get('status') || p.status === query.get('status'))
        .filter((p) => !query.get('categoryId') || p.categoryId === query.get('categoryId'))
        .filter((p) => !query.get('supplierId') || p.supplierId === query.get('supplierId'))
        .filter((p) => flag(query.get('isRecommended')) === null || p.isRecommended === flag(query.get('isRecommended')))
        .filter((p) => !query.get('availability') || (query.get('availability') === 'in_stock' ? p.totalQuantity > 0 : p.totalQuantity === 0));
      return paged(sorted(rows, query.get('sort'), '-createdAt'), context);
    }),
    route('POST', '/admin/products', async ({ body }) => {
      const data = await read(body);
      const problems = missingFields(data, ['name', 'description', 'categoryId', 'price', 'supplierCost', 'seo', 'variants']);
      if (problems.length) return validation(problems);
      const bad = refs(data);
      const id = `product-${(store.sequence += 1)}`;
      const product = {
        id, slug: data.slug ?? slugify(data.name.en), name: data.name, description: data.description, categoryId: data.categoryId, supplierId: data.supplierId ?? null, status: data.status ?? 'draft',
        price: data.price, supplierCost: data.supplierCost, discount: data.discount ?? null, isRecommended: data.isRecommended ?? false, seo: data.seo, mediaIds: data.mediaIds ?? [], video: null,
        createdAt: iso(0),
      } as S['AdminProduct'];
      product.variants = withVariantIds(product, data.variants);
      if (bad) return badReference(bad);
      if (store.products.some((p) => p.slug === product.slug)) return failure(409, 'SLUG_ALREADY_EXISTS', 'That slug is already used.', [{ field: 'slug', rule: 'unique', message: 'Slug already used.' }]);
      if (product.status !== 'draft' && product.status !== 'archived') {
        const missing = incomplete(refreshProduct(product));
        if (missing) return missing;
      }
      store.products.unshift(refreshProduct(product));
      return json201(product);
    }),
    route('GET', '/admin/products/:id', ({ params }) => {
      const product = store.products.find((p) => p.id === params.id);
      return product ? ok(product) : notFound();
    }),
    route('PATCH', '/admin/products/:id', async ({ params, body }) => {
      const product = store.products.find((p) => p.id === params.id);
      if (!product) return notFound();
      const data = await read(body);
      const bad = refs(data);
      if (bad) return badReference(bad);
      if (data.slug && store.products.some((p) => p.slug === data.slug && p.id !== product.id)) return failure(409, 'SLUG_ALREADY_EXISTS', 'That slug is already used.', [{ field: 'slug', rule: 'unique', message: 'Slug already used.' }]);
      Object.assign(product, data);
      return ok(refreshProduct(product));
    }),
    route('PATCH', '/admin/products/:id/status', async ({ params, body }) => {
      const product = store.products.find((p) => p.id === params.id);
      if (!product) return notFound();
      const { status } = (await body()) as Body;
      if (status === 'active' || status === 'out_of_stock') {
        const missing = incomplete(product);
        if (missing) return missing;
      }
      product.status = status;
      return ok(product);
    }),
    route('DELETE', '/admin/products/:id', ({ params }) => {
      const product = store.products.find((p) => p.id === params.id);
      if (!product) return notFound();
      if (product.status !== 'draft') return inUse('Only drafts can be deleted; archive the product instead.');
      store.products.splice(store.products.indexOf(product), 1);
      return ok({ deleted: true });
    }),
    route('POST', '/admin/products/:id/variants', async ({ params, body }) => {
      const product = store.products.find((p) => p.id === params.id);
      if (!product) return notFound();
      const data = (await body()) as Body;
      const problems = missingFields(data, ['quantity']);
      if (problems.length) return validation(problems);
      product.variants.push(...withVariantIds(product, [data]));
      return json201(refreshProduct(product));
    }),
    route('PATCH', '/admin/products/:id/variants/:variantId', async ({ params, body }) => {
      const product = store.products.find((p) => p.id === params.id);
      const variant = product?.variants.find((v) => v.id === params.variantId);
      if (!product || !variant) return notFound();
      const patch = (await body()) as Body;
      const available = patch.available ?? patch.quantity;
      Object.assign(variant, patch, available === undefined ? {} : { quantity: available, available });
      return ok(refreshProduct(product));
    }),
    route('DELETE', '/admin/products/:id/variants/:variantId', ({ params }) => {
      const product = store.products.find((p) => p.id === params.id);
      const variant = product?.variants.find((v) => v.id === params.variantId);
      if (!product || !variant) return notFound();
      if (product.variants.length === 1) return failure(422, 'VALIDATION_FAILED', 'A product keeps at least one variant.', [{ field: 'variants', rule: 'min', message: 'At least one variant is required.' }]);
      product.variants.splice(product.variants.indexOf(variant), 1);
      return ok(refreshProduct(product));
    }),
  ];
}

const read = async (body: () => Promise<unknown>): Promise<Body> => ((await body()) ?? {}) as Body;

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

async function readUpload(request: Request): Promise<Response | File> {
  const file = (await request.clone().formData().catch(() => null))?.get('file');
  if (!file || typeof file === 'string') return validation([{ field: 'file', rule: 'required', message: 'A file is required.' }]);
  if (file.size > MAX_UPLOAD_BYTES) return failure(413, 'PAYLOAD_TOO_LARGE', 'The file is too large.');
  if (!file.type.startsWith('image/')) return failure(415, 'UNSUPPORTED_MEDIA_TYPE', 'Only images are supported in the mock.');
  return file;
}

function mediaRoutes(store: Store): MockRoute[] {
  const make = (id: string, attached = false) => imageMedia(id, (store.sequence * 37) % 360, 'Upload', attached);
  return [
    route('POST', '/admin/media', async ({ request }) => {
      const file = await readUpload(request);
      if (file instanceof Response) return file;
      const created = make(`media-${(store.sequence += 1)}`);
      store.media.unshift(created);
      return json201(created);
    }),
    route('GET', '/admin/media', (context) => {
      const attached = flag(context.query.get('attached'));
      const kind = context.query.get('kind');
      return paged(store.media.filter((m) => (attached === null || m.attached === attached) && (!kind || m.kind === kind)), context);
    }),
    route('GET', '/admin/media/:id', ({ params }) => {
      const media = store.media.find((m) => m.id === params.id);
      return media ? ok(media) : notFound();
    }),
    route('PUT', '/admin/media/:id/file', async ({ params, request }) => {
      const media = store.media.find((m) => m.id === params.id);
      if (!media) return notFound();
      const file = await readUpload(request);
      if (file instanceof Response) return file;
      Object.assign(media, make(media.id, media.attached), { createdAt: media.createdAt });
      return ok(media);
    }),
    route('DELETE', '/admin/media/:id', ({ params }) => {
      const media = store.media.find((m) => m.id === params.id);
      if (!media) return notFound();
      if (media.attached) return inUse('Detach this media before deleting it.');
      store.media.splice(store.media.indexOf(media), 1);
      return ok({ id: media.id, deleted: true });
    }),
  ];
}

function peopleRoutes(store: Store): MockRoute[] {
  const find = (id: string | undefined) => store.customers.find((c) => c.id === id);
  const flagged = (action: (customer: S['AdminCustomer'], body: Body) => void) => async ({ params, body }: MockContext) => {
    const customer = find(params.id);
    if (!customer) return notFound();
    action(customer, await read(body));
    return json201(customer);
  };
  return [
    route('GET', '/admin/customers', (context) => {
      const { query } = context;
      const search = (query.get('search') ?? '').toLowerCase();
      const rows = store.customers
        .filter((c) => !search || `${c.firstName} ${c.lastName} ${c.phone}`.toLowerCase().includes(search))
        .filter((c) => !query.get('status') || c.status === query.get('status'))
        .filter((c) => !query.get('tag') || c.tags.includes(query.get('tag') as string));
      return paged(sorted(rows, query.get('sort'), '-createdAt'), context);
    }),
    route('GET', '/admin/customers/tags', () => ok([...new Set(store.customers.flatMap((c) => c.tags))].sort())),
    route('GET', '/admin/customers/:id', ({ params }) => {
      const customer = find(params.id);
      return customer ? ok({ ...customer, addresses: store.addresses.filter((a) => a.recipientName === `${customer.firstName} ${customer.lastName}`) }) : notFound();
    }),
    route('POST', '/admin/customers/:id/block', flagged((c, b) => Object.assign(c, { status: 'blocked', blockedAt: iso(0), blockReason: b.reason ?? null }))),
    route('POST', '/admin/customers/:id/unblock', flagged((c) => Object.assign(c, { status: 'active', blockedAt: null, blockReason: null }))),
    route('PATCH', '/admin/customers/:id/notes', async ({ params, body }) => {
      const customer = find(params.id);
      const data = await read(body);
      if (!customer) return notFound();
      if (typeof data.notes !== 'string' || data.notes.length > 2000) return validation([{ field: 'notes', rule: 'maxLength', message: 'Notes are too long (max 2000).' }]);
      customer.notes = data.notes;
      return ok(customer);
    }),
    route('PATCH', '/admin/customers/:id/tags', async ({ params, body }) => {
      const customer = find(params.id);
      const data = await read(body);
      if (!customer) return notFound();
      if (!Array.isArray(data.tags) || data.tags.length > 20) return validation([{ field: 'tags', rule: 'maxSize', message: 'Use at most 20 tags.' }]);
      customer.tags = data.tags;
      return ok(customer);
    }),
    ...crud<S['AdminSupplier']>(store, {
      path: '/admin/suppliers', prefix: 'supplier', items: () => store.suppliers, sort: 'name', required: ['name'], searchOf: (s) => `${s.name} ${s.company ?? ''}`,
      build: (b, id) => ({ id, name: b.name, company: b.company ?? null, contactPerson: b.contactPerson ?? null, phone: b.phone ?? null, whatsapp: b.whatsapp ?? null, email: b.email ?? null, address: b.address ?? null, isActive: b.isActive ?? true, notes: b.notes ?? '', createdAt: iso(0) }),
      guardDelete: (s) => (store.products.some((p) => p.supplierId === s.id) || store.orders.some((o) => o.suppliers.some((x) => x.supplierId === s.id)) ? inUse('This supplier has products or orders; deactivate it instead.') : null),
      detail: (s) => {
        const payables = supplierPayables(store).filter((p) => p.supplierId === s.id);
        const mine = store.products.filter((p) => p.supplierId === s.id);
        const orders = store.orders.filter((o) => o.suppliers.some((x) => x.supplierId === s.id));
        const problems = orders.filter((o) => ['DELIVERY_FAILED', 'RETURNED', 'REFUNDED'].includes(o.status)).length;
        const sum = (rows: typeof payables, key: 'amountDue' | 'paidAmount') => rows.reduce((total, p) => total + (p[key] ?? 0), 0);
        return {
          ...s, products: { total: mine.length, active: mine.filter((p) => p.status === 'active').length, outOfStock: mine.filter((p) => p.status === 'out_of_stock').length },
          outstanding: { orders: payables.filter((p) => p.status === 'PENDING').length, amount: sum(payables.filter((p) => p.status === 'PENDING'), 'amountDue') },
          paid: { orders: payables.filter((p) => p.status === 'SETTLED').length, amount: sum(payables, 'paidAmount') },
          performance: { orders: orders.length, delivered: orders.filter((o) => o.deliveredAt).length, problemOrders: problems, problemRate: orders.length ? Math.round((problems / orders.length) * 100) / 100 : 0 },
        };
      },
    }),
    route('GET', '/admin/suppliers/:id/products', (context) => {
      if (!store.suppliers.some((s) => s.id === context.params.id)) return notFound();
      return paged(store.products.filter((p) => p.supplierId === context.params.id).map((p) => ({ id: p.id, name: p.name, status: p.status, price: p.price, supplierCost: p.supplierCost, stock: p.totalQuantity })), context);
    }),
    route('GET', '/admin/suppliers/:id/payments', (context) => {
      if (!store.suppliers.some((s) => s.id === context.params.id)) return notFound();
      const status = context.query.get('status');
      return paged(supplierPayables(store).filter((p) => p.supplierId === context.params.id && (!status || p.status === status)), context);
    }),
    ...crud<S['AdminDeliveryCompany']>(store, {
      path: '/admin/delivery-companies', prefix: 'company', items: () => store.companies, sort: 'name', required: ['name'],
      build: (b, id) => ({ id, name: b.name, contactPerson: b.contactPerson ?? null, phone: b.phone ?? null, email: b.email ?? null, isActive: b.isActive ?? true, notes: b.notes ?? '', zoneCosts: [], createdAt: iso(0) }),
      guardDelete: (c) => (store.orders.some((o) => o.deliveryAttempts.some((a) => a.companyId === c.id)) ? inUse('A delivery attempt already used this company.') : null),
      detail: (c) => ({ ...c, balance: deliveryBalance(deliverySettlements(store).filter((s) => s.companyId === c.id)) }),
    }),
    route('PUT', '/admin/delivery-companies/:id/zone-costs/:areaId', async ({ params, body }) => {
      const company = store.companies.find((c) => c.id === params.id);
      const data = await read(body);
      if (!company) return notFound();
      if (!store.areas.some((a) => a.id === params.areaId)) return failure(422, 'CATALOG_REFERENCE_INVALID', 'The area does not exist.', [{ field: 'areaId', rule: 'reference', message: 'Unknown area.' }]);
      if (!Number.isInteger(data.cost) || data.cost < 0) return validation([{ field: 'cost', rule: 'min', message: 'The cost must be a whole number of fils.' }]);
      company.zoneCosts = [...company.zoneCosts.filter((z) => z.areaId !== params.areaId), { areaId: params.areaId as string, cost: data.cost }];
      return ok(company);
    }),
    route('DELETE', '/admin/delivery-companies/:id/zone-costs/:areaId', ({ params }) => {
      const company = store.companies.find((c) => c.id === params.id);
      if (!company) return notFound();
      company.zoneCosts = company.zoneCosts.filter((z) => z.areaId !== params.areaId);
      return ok(company);
    }),
    route('GET', '/admin/delivery-companies/:id/settlements', (context) => {
      if (!store.companies.some((c) => c.id === context.params.id)) return notFound();
      const all = deliverySettlements(store).filter((s) => s.companyId === context.params.id);
      return pagedWith(all.filter((s) => !context.query.get('status') || s.status === context.query.get('status')), context, { pending: deliveryBalance(all) });
    }),
  ];
}

function placeRoutes(store: Store): MockRoute[] {
  return [
    ...crud<S['AdminCity']>(store, {
      path: '/admin/locations/cities', prefix: 'city', items: () => store.cities, sort: 'sortOrder', required: ['name'], searchOf: (c) => textOf(c.name),
      build: (b, id) => ({ id, name: b.name, sortOrder: b.sortOrder ?? 0, isActive: b.isActive ?? true, createdAt: iso(0) }),
      guardDelete: (c) => (store.areas.some((a) => a.cityId === c.id) ? inUse('This city still has areas.') : null),
    }),
    ...crud<S['AdminArea']>(store, {
      path: '/admin/locations/areas', prefix: 'area', items: () => store.areas, sort: 'name', required: ['name', 'cityId', 'deliveryFee'], searchOf: (a) => textOf(a.name),
      matches: (a, q) => !q.get('cityId') || a.cityId === q.get('cityId'),
      build: (b, id) => ({ id, cityId: b.cityId, name: b.name, deliveryFee: b.deliveryFee, isActive: b.isActive ?? true, createdAt: iso(0) }),
      guardDelete: (a) => (store.orders.some((o) => o.address.areaId === a.id) ? inUse('Addresses use this area; deactivate it instead.') : null),
    }),
  ];
}

function contentRoutes(store: Store): MockRoute[] {
  const bannerImage = (b: Body, current?: S['AdminBanner']) => (resolveMedia(store, [(b.imageId ?? (current as S['AdminBanner']).imageId) as string])[0] ?? null) as S['AdminBanner']['image'];
  return [
    route('GET', '/admin/reviews', (context) => {
      const { query } = context;
      const search = (query.get('search') ?? '').toLowerCase();
      const hidden = flag(query.get('hidden'));
      const rows = store.reviews
        .filter((r) => !search || `${r.comment} ${r.authorName}`.toLowerCase().includes(search))
        .filter((r) => (hidden === null ? true : r.hidden === hidden))
        .filter((r) => !query.get('rating') || r.rating === Number(query.get('rating')))
        .filter((r) => !query.get('productId') || r.productId === query.get('productId'));
      return paged(sorted(rows, query.get('sort'), '-createdAt'), context);
    }),
    route('GET', '/admin/reviews/:id', ({ params }) => {
      const review = store.reviews.find((r) => r.id === params.id);
      return review ? ok(review) : notFound();
    }),
    route('POST', '/admin/reviews/:id/hide', async ({ params, body }) => {
      const review = store.reviews.find((r) => r.id === params.id);
      if (!review) return notFound();
      Object.assign(review, { hidden: true, hiddenAt: iso(0), hiddenReason: ((await body()) as Body | null)?.reason ?? null });
      return ok(review);
    }),
    route('POST', '/admin/reviews/:id/unhide', ({ params }) => {
      const review = store.reviews.find((r) => r.id === params.id);
      if (!review) return notFound();
      Object.assign(review, { hidden: false, hiddenAt: null, hiddenReason: null });
      return ok(review);
    }),
    route('POST', '/admin/notifications/broadcast', async ({ body }) => {
      const data = await read(body);
      const problems = ['title', 'body'].flatMap((field) => ['ar', 'en'].filter((lang) => !data[field]?.[lang]).map((lang) => ({ field: `${field}.${lang}`, rule: 'required', message: `${field}.${lang} is required.` })));
      if (problems.length) return validation(problems);
      const broadcast: S['AdminNotificationBroadcast'] = { id: `broadcast-${(store.sequence += 1)}`, title: data.title, body: data.body, data: data.data ?? {}, status: 'pending', delivered: 0, createdAt: iso(0), completedAt: null };
      store.broadcasts.unshift(broadcast);
      const response = ok(broadcast);
      return new Response(response.body, { status: 202, headers: response.headers });
    }),
    route('GET', '/admin/notifications/broadcasts', (context) => paged(store.broadcasts, context)),
    route('GET', '/admin/notifications/broadcasts/:id', ({ params }) => {
      const broadcast = store.broadcasts.find((b) => b.id === params.id);
      return broadcast ? ok(broadcast) : notFound();
    }),
    ...crud<S['AdminBanner']>(store, {
      path: '/admin/banners', prefix: 'banner', items: () => store.banners, sort: 'sortOrder', required: ['title', 'imageId'],
      build: (b, id) => ({ id, title: b.title, subtitle: b.subtitle ?? null, imageId: b.imageId, image: bannerImage(b), ctaLabel: b.ctaLabel ?? null, ctaLink: b.ctaLink ?? null, sortOrder: b.sortOrder ?? 0, isActive: b.isActive ?? true, createdAt: iso(0), updatedAt: iso(0) }),
      patch: (item, b) => {
        if (b.imageId && !resolveMedia(store, [b.imageId]).length) return failure(422, 'CATALOG_REFERENCE_INVALID', 'The image does not exist.', [{ field: 'imageId', rule: 'reference', message: 'Unknown image.' }]);
        Object.assign(item, b, { image: bannerImage(b, item), updatedAt: iso(0) });
      },
    }),
    route('GET', '/admin/pages', () => ok(store.pages)),
    route('GET', '/admin/pages/:slug', ({ params }) => {
      const found = store.pages.find((p) => p.slug === params.slug);
      return found ? ok(found) : notFound();
    }),
    route('PUT', '/admin/pages/:slug', async ({ params, body }) => {
      const found = store.pages.find((p) => p.slug === params.slug);
      if (!found) return notFound();
      const data = (await body()) as S['PageBodyDto'];
      const empty = (['ar', 'en'] as const).flatMap((lang) => (['title', 'content'] as const).filter((part) => !data[part]?.[lang]?.trim()).map((part) => `${part}.${lang}`));
      if (data.isPublished && empty.length) return validation(empty.map((field) => ({ field, rule: 'required', message: `${field} is required to publish.` })));
      Object.assign(found, { title: data.title, content: data.content, isPublished: data.isPublished, exists: true, updatedAt: iso(0) });
      return ok(found);
    }),
  ];
}

function financeRoutes(store: Store): MockRoute[] {
  const settle = (map: Store['supplierPaid'] | Store['deliveryReceived'], key: string, amount: number, extra: Body = {}) => (map as Map<string, unknown>).set(key, { amount, at: iso(0), netGroupId: null, ...extra });
  const filtered = <T extends { status: string }>(rows: T[], query: URLSearchParams) => rows.filter((r) => !query.get('status') || r.status === query.get('status'));
  return [
    route('GET', '/admin/finance/report', ({ query }) => {
      const { valid } = range(query);
      return valid ? ok(report(store, query)) : validation([{ field: 'from', rule: 'range', message: 'from must not be after to.' }]);
    }),
    route('GET', '/admin/finance/supplier-payments', (context) => {
      const rows = filtered(supplierPayables(store), context.query).filter((r) => !context.query.get('supplierId') || r.supplierId === context.query.get('supplierId'));
      const open = rows.filter((r) => r.status === 'PENDING');
      return pagedWith(rows, context, { pending: { count: open.length, amount: open.reduce((sum, r) => sum + r.amountDue, 0) } });
    }),
    route('POST', '/admin/finance/supplier-payments/:orderId/:supplierId', async ({ params, body }) => {
      const row = supplierPayables(store).find((p) => p.orderId === params.orderId && p.supplierId === params.supplierId);
      const data = await read(body);
      if (!row) return failure(422, 'FINANCE_NOT_SETTLEABLE', 'Only delivered orders can be paid.');
      if (row.status === 'SETTLED') return failure(409, 'FINANCE_ALREADY_SETTLED', 'This payment is already recorded.');
      settle(store.supplierPaid, `${params.orderId}:${params.supplierId}`, data.amount ?? row.amountDue, { reference: data.reference });
      return json201(supplierPayables(store).find((p) => p.orderId === params.orderId && p.supplierId === params.supplierId));
    }),
    route('DELETE', '/admin/finance/supplier-payments/:orderId/:supplierId', ({ params }) =>
      store.supplierPaid.delete(`${params.orderId}:${params.supplierId}`) ? ok({ deleted: true }) : notFound()),
    route('GET', '/admin/finance/delivery-settlements', (context) => {
      const { query } = context;
      const rows = filtered(deliverySettlements(store), query).filter((r) => (!query.get('companyId') || r.companyId === query.get('companyId')) && (!query.get('direction') || r.direction === query.get('direction')));
      return pagedWith(rows, context, { pending: deliveryBalance(deliverySettlements(store)) });
    }),
    route('POST', '/admin/finance/delivery-settlements/:orderId/:attemptId', async ({ params, body }) => {
      const row = deliverySettlements(store).find((s) => s.orderId === params.orderId && s.attemptId === params.attemptId);
      const data = await read(body);
      if (!row) return failure(422, 'FINANCE_NOT_SETTLEABLE', 'This attempt cannot be settled.');
      if (row.status === 'SETTLED') return failure(409, 'FINANCE_ALREADY_SETTLED', 'This settlement is already recorded.');
      settle(store.deliveryReceived, `${params.orderId}:${params.attemptId}`, data.amount ?? row.expected);
      return json201(deliverySettlements(store).find((s) => s.attemptId === params.attemptId));
    }),
    route('DELETE', '/admin/finance/delivery-settlements/:orderId/:attemptId', ({ params }) =>
      store.deliveryReceived.delete(`${params.orderId}:${params.attemptId}`) ? ok({ deleted: true }) : notFound()),
    route('POST', '/admin/finance/delivery-companies/:companyId/net-settlement', ({ params }) => {
      if (!store.companies.some((c) => c.id === params.companyId)) return notFound();
      const open = deliverySettlements(store).filter((s) => s.companyId === params.companyId && s.status === 'PENDING');
      const netGroupId = `net-${(store.sequence += 1)}`;
      for (const row of open) settle(store.deliveryReceived, `${row.orderId}:${row.attemptId}`, row.expected, { netGroupId });
      const received = open.filter((r) => r.direction === 'RECEIVE').reduce((sum, r) => sum + r.expected, 0);
      const paid = open.filter((r) => r.direction === 'PAY').reduce((sum, r) => sum + r.expected, 0);
      return json201({ companyId: params.companyId, netGroupId, shipments: open.filter((r) => r.direction === 'RECEIVE').length, failedAttempts: open.filter((r) => r.direction === 'PAY').length, received, paid, net: received - paid });
    }),
    route('GET', '/admin/dashboard/cards', ({ query }) => (range(query).valid ? ok(cards(store, query)) : validation([{ field: 'from', rule: 'range', message: 'from must not be after to.' }]))),
    route('GET', '/admin/dashboard/charts', ({ query }) => (range(query).valid ? ok(charts(store, query)) : validation([{ field: 'from', rule: 'range', message: 'from must not be after to.' }]))),
  ];
}

function orderRoutes(store: Store): MockRoute[] {
  const act = (fn: (order: S['AdminOrder'], data: Body) => Response, created = false) => async ({ params, body }: MockContext) => {
    const order = store.orders.find((o) => o.id === params.id || o.orderNumber === params.id);
    if (!order) return notFound();
    const response = fn(order, await read(body));
    return created && response.ok ? new Response(response.body, { status: 201, headers: response.headers }) : response;
  };
  const required = (fields: string[], fn: (order: S['AdminOrder'], data: Body) => Response) => (order: S['AdminOrder'], data: Body) => {
    const problems = missingFields(data, fields);
    return problems.length ? validation(problems) : fn(order, data);
  };
  return [
    route('GET', '/admin/orders', (context) => orderPage(store, context)),
    route('GET', '/admin/orders/:id', ({ params }) => {
      const order = store.orders.find((o) => o.id === params.id || o.orderNumber === params.id);
      return order ? ok(order) : notFound();
    }),
    route('POST', '/admin/orders/:id/transition', act(required(['to'], (o, b) => transition(store, o, b)), true)),
    route('PATCH', '/admin/orders/:id/suppliers/:supplierId', async (context) => {
      const data = await read(context.body);
      const order = store.orders.find((o) => o.id === context.params.id);
      return order ? supplierStep(order, context.params.supplierId as string, data.status) : notFound();
    }),
    route('POST', '/admin/orders/:id/switch-supplier', act(required(['items'], (o, b) => switchSupplier(store, o, b)), true)),
    route('POST', '/admin/orders/:id/refunds', act(required(['amount'], (o, b) => refund(o, b)), true)),
    route('PATCH', '/admin/orders/:id/shipment', act(shipment)),
    route('POST', '/admin/orders/:id/correct-status', act(required(['reason'], (o) => correct(o)), true)),
    route('PATCH', '/admin/orders/:id/notes', act((o, b) => ok(Object.assign(o, { notes: b.notes ?? '' })))),
  ];
}

function systemRoutes(store: Store): MockRoute[] {
  const status = (): S['AdminSearchStatus'] => ({
    engine: store.search.engine, collection: 'products_v1', indexedDocuments: store.search.indexed, publishedProducts: store.products.filter((p) => p.status === 'active').length,
    inSync: store.search.indexed === store.products.filter((p) => p.status === 'active').length,
    sync: { status: store.outbox.length ? 'degraded' : 'ok', engine: store.search.engine, pendingEvents: 0, inFlightEvents: 0, failedEvents: store.outbox.length, oldestUnprocessedSeconds: 0, lagWarnSeconds: 300, lastReconcile: store.search.lastReconcile },
  });
  return [
    route('GET', '/admin/search/status', () => ok(status())),
    route('POST', '/admin/search/reindex', () => {
      store.search.indexed = store.products.filter((p) => p.status === 'active').length;
      const response = ok({ jobId: `job-${(store.sequence += 1)}`, status: 'queued' });
      return new Response(response.body, { status: 202, headers: response.headers });
    }),
    route('POST', '/admin/search/reconcile', () => {
      const published = store.products.filter((p) => p.status === 'active').length;
      const result = { at: iso(0), missing: Math.max(0, published - store.search.indexed), outdated: 0, extra: Math.max(0, store.search.indexed - published), fixed: Math.abs(published - store.search.indexed) };
      store.search.indexed = published;
      store.search.lastReconcile = result;
      return ok(result);
    }),
    route('GET', '/admin/settings', () => ok(store.settings)),
    route('PATCH', '/admin/settings/:key', async ({ params, body }) => {
      const setting = store.settings.find((s) => s.key === params.key);
      if (!setting) return notFound();
      const { value } = (await body()) as Body;
      if (!Number.isInteger(value) || value < setting.min || value > setting.max) return validation([{ field: 'value', rule: 'range', message: `Use a whole number from ${setting.min} to ${setting.max}.` }]);
      Object.assign(setting, { value, updatedAt: iso(0) });
      return ok(setting);
    }),
    route('GET', '/admin/outbox/failed', (context) => paged(store.outbox, context)),
    route('POST', '/admin/outbox/retry', async ({ body }) => {
      const ids = ((await body()) as Body | null)?.ids as string[] | undefined;
      const retried = store.outbox.filter((e) => !ids || ids.includes(e.id)).length;
      store.outbox = store.outbox.filter((e) => ids && !ids.includes(e.id));
      return json201({ retried });
    }),
  ];
}

const cookieSet = () => document.cookie.split('; ').includes(COOKIE);

function authRoutes(): MockRoute[] {
  const tokens = { accessToken: ACCESS_TOKEN, tokenType: 'Bearer', expiresIn: 900 };
  return [
    route('POST', '/admin/auth/login', async ({ body }) => {
      const data = await read(body);
      const problems = missingFields(data, ['email', 'password']);
      if (problems.length) return validation(problems);
      if (data.email !== ADMIN.email || data.password !== MOCK_PASSWORD) return failure(401, 'INVALID_CREDENTIALS', 'The email or password is wrong.');
      document.cookie = `${COOKIE}; path=/`;
      return ok({ ...tokens, admin: ADMIN });
    }),
    route('POST', '/admin/auth/refresh', () => (cookieSet() ? ok(tokens) : failure(401, 'INVALID_REFRESH_TOKEN', 'Please sign in again.'))),
    route('POST', '/admin/auth/logout', () => {
      document.cookie = `${COOKIE}; path=/; max-age=0`;
      return ok({ loggedOut: true });
    }),
    route('GET', '/admin/auth/me', () => ok(ADMIN)),
  ];
}

export const adminRoutes = (store: Store): MockRoute[] => [
  ...authRoutes(), ...orderRoutes(store), ...catalogRoutes(store), ...mediaRoutes(store), ...peopleRoutes(store), ...placeRoutes(store), ...contentRoutes(store), ...financeRoutes(store), ...systemRoutes(store),
];

const isOpen = (path: string) => /\/admin\/auth\/(login|refresh|logout)$/.test(path);

/**
 * Admin mock backend. Auth always works (a scenario would otherwise lock everything out); every other route needs the
 * bearer token, and then follows the scenario. State lives in memory for the life of the page.
 */
export function createAdminMockFetch(scenario: MockScenario = 'ok'): typeof fetch {
  const routes = adminRoutes(createStore(scenario));
  const normal = createMockFetch(routes, 'ok');
  const scripted = createMockFetch(routes, scenario);
  return async (input, init) => {
    const request = new Request(input, init);
    if (isOpen(new URL(request.url).pathname)) return normal(request);
    if (request.headers.get('Authorization') !== `Bearer ${ACCESS_TOKEN}`) return failure(401, 'UNAUTHENTICATED', 'Please sign in.');
    return scripted(request);
  };
}

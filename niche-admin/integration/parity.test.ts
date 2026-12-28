import { beforeAll, describe, expect, it } from 'vitest';
import { ACCESS_TOKEN, createMockAdminFetch } from '../src/mocks';
import { AdminApi, BACKEND_URL } from './client';

/** Keys of an object, deeply, with array items merged (`a.b`, `list[].c`). Nulls end the path. */
function shape(value: unknown, prefix = '', into = new Set<string>(), blank = new Set<string>()): { keys: Set<string>; blank: Set<string> } {
  if (value === null || (Array.isArray(value) && value.length === 0)) blank.add(prefix);
  if (Array.isArray(value)) value.forEach((item) => shape(item, `${prefix}[]`, into, blank));
  else if (value && typeof value === 'object') Object.entries(value).forEach(([key, child]) => (into.add(prefix ? `${prefix}.${key}` : key), shape(child, prefix ? `${prefix}.${key}` : key, into, blank)));
  return { keys: into, blank };
}

const PATHS = [
  '/orders', '/orders/:order', '/products', '/products/:product', '/categories', '/media', '/customers', '/customers/tags', '/customers/:customer', '/suppliers', '/suppliers/:supplier',
  '/delivery-companies', '/delivery-companies/:company', '/finance/supplier-payments', '/finance/delivery-settlements', '/locations/cities', '/locations/areas', '/reviews', '/banners',
  '/pages', '/notifications/broadcasts', '/settings', '/search/status', '/dashboard/cards',
];

// Optional in the OpenAPI schema: only present on some rows (corrections).
const OPTIONAL = new Set(['timeline[].note', 'timeline[].corrects']);

// The mock must expose every field the real API sends, so a screen built on the mock never misses data at integration time.
describe.skipIf(!BACKEND_URL)('mock data keeps the real response shape', () => {
  const real = new AdminApi();
  const mock = createMockAdminFetch('ok');
  const mockGet = async (path: string) => {
    const res = await mock(`http://mock.test/api/v1/admin${path}`, { headers: { authorization: `Bearer ${ACCESS_TOKEN}` } });
    return (await res.json()) as { data: unknown };
  };
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    await real.login();
    const mockIds = await Promise.all(['orders', 'products', 'customers', 'suppliers', 'delivery-companies'].map(async (name) => [name, ((await mockGet(`/${name}`)).data as { id: string }[])[0]?.id] as const));
    const realIds = await Promise.all(['orders', 'products', 'customers', 'suppliers', 'delivery-companies'].map(async (name) => [name, (await real.get(`/${name}`)).body.data[0]?.id] as const));
    Object.assign(ids, Object.fromEntries(mockIds.map(([name, id]) => [`mock:${name}`, id])), Object.fromEntries(realIds.map(([name, id]) => [`real:${name}`, id])));
  });

  const resolve = (path: string, side: 'mock' | 'real') =>
    path.replace(':order', ids[`${side}:orders`] ?? '').replace(':product', ids[`${side}:products`] ?? '').replace(':customer', ids[`${side}:customers`] ?? '')
      .replace(':supplier', ids[`${side}:suppliers`] ?? '').replace(':company', ids[`${side}:delivery-companies`] ?? '');

  it.each(PATHS)('%s', async (path) => {
    const realKeys = shape((await real.get(resolve(path, 'real'))).body.data).keys;
    const mock = shape((await mockGet(resolve(path, 'mock'))).data);
    // Children of a value that is null or an empty list in the mock cannot be compared.
    const missing = [...realKeys].filter((key) => !OPTIONAL.has(key) && !mock.keys.has(key) && ![...mock.blank].some((blank) => key.startsWith(`${blank}.`) || key.startsWith(`${blank}[]`)));
    expect(missing, `fields the real API sends but the mock lacks on ${path}`).toEqual([]);
  });
});

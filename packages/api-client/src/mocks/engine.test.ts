import { describe, expect, it } from 'vitest';
import { MOCK_MARKER, createMockFetch, failure, ok, page, route } from './engine';

const call = async (fetchImpl: typeof fetch, path: string, init?: RequestInit) => {
  const response = await fetchImpl(`http://mock/api/v1${path}`, init);
  return { status: response.status, body: (await response.json()) as { success: boolean; data?: unknown; meta?: unknown; error?: { code: string; details: unknown[] } } };
};

const routes = [
  route('GET', '/items', ({ query, scenario }) => (scenario === 'empty' ? page([]) : page([1, 2, 3], Number(query.get('page') ?? 1), 2))),
  route('GET', '/items/featured', () => ok('static wins')),
  route('GET', '/items/:id', ({ params }) => ok(params.id)),
  route('POST', '/items', async ({ body }) => ok(await body())),
  route('DELETE', '/items/:id', () => failure(409, 'CONFLICT', 'In use', [{ field: 'id' }])),
];

describe('mock engine', () => {
  it('matches static routes first, then params, and decodes them', async () => {
    const mock = createMockFetch(routes);
    expect((await call(mock, '/items/featured')).body.data).toBe('static wins');
    expect((await call(mock, '/items/a%20b')).body.data).toBe('a b');
  });

  it('matches by method and reads the JSON body (null when absent or invalid)', async () => {
    const mock = createMockFetch(routes);
    expect((await call(mock, '/items', { method: 'POST', body: '{"a":1}' })).body.data).toEqual({ a: 1 });
    expect((await call(mock, '/items', { method: 'POST', body: 'oops' })).body.data).toBeNull();
    expect((await call(mock, '/items/9', { method: 'DELETE' })).body.error).toMatchObject({ code: 'CONFLICT', details: [{ field: 'id' }] });
  });

  it('paginates with meta', async () => {
    const mock = createMockFetch(routes);
    expect(await call(mock, '/items?page=2')).toMatchObject({ body: { data: [3], meta: { page: 2, limit: 2, total: 3, totalPages: 2 } } });
    expect((await call(mock, '/items')).body.data).toEqual([1, 2]);
    expect((await call(createMockFetch(routes, 'empty'), '/items')).body.meta).toMatchObject({ total: 0, totalPages: 0 });
  });

  it('returns ROUTE_NOT_FOUND for unknown paths and methods, and serves health', async () => {
    const mock = createMockFetch(routes);
    expect((await call(mock, '/nope')).body.error?.code).toBe('ROUTE_NOT_FOUND');
    expect((await call(mock, '/items/featured/x')).status).toBe(404);
    expect((await call(mock, '/items/1', { method: 'PATCH' })).status).toBe(404);
    expect((await call(mock, '/health')).body.data).toEqual({ status: 'ok', uptimeSeconds: 1 });
  });

  it('fails everything but health in the error scenario and delays in the slow one', async () => {
    const failing = createMockFetch(routes, 'error');
    expect((await call(failing, '/items')).body.error?.code).toBe('INTERNAL_ERROR');
    expect((await call(failing, '/health')).status).toBe(200);
    const started = Date.now();
    expect((await call(createMockFetch(routes, 'slow'), '/health')).status).toBe(200);
    expect(Date.now() - started).toBeGreaterThanOrEqual(1400);
    expect(MOCK_MARKER).toBe('niche-mock-data-marker');
  });
});

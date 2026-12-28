import { banners, categories, productDetail, products } from './fixtures';

export { MOCK_MARKER } from './fixtures';

/** `ok` returns data, `empty` returns empty lists, `error` returns a server error, `slow` delays then returns data. */
export type MockScenario = 'ok' | 'empty' | 'error' | 'slow';

const SLOW_MS = 1500;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const ok = (data: unknown, meta?: unknown) => json({ success: true, data, ...(meta ? { meta } : {}), message: 'OK' });

const failure = (status: number, code: string, message: string) =>
  json({ success: false, error: { code, message, details: [] }, requestId: 'mock-request' }, status);

const page = (items: unknown[]) => ok(items, { page: 1, limit: 20, total: items.length, totalPages: items.length ? 1 : 0 });

/** A fetch that follows the API contract without a backend. */
export function createMockFetch(scenario: MockScenario = 'ok'): typeof fetch {
  return async (input, init) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    const path = url.pathname.replace(/^\/api\/v1/, '');
    const empty = scenario === 'empty';

    if (scenario === 'slow') await new Promise((resolve) => setTimeout(resolve, SLOW_MS));
    if (scenario === 'error' && path !== '/health') {
      return failure(500, 'INTERNAL_ERROR', 'Something went wrong. Please try again.');
    }

    if (path === '/health') return ok({ status: 'ok', uptimeSeconds: 1 });
    if (path === '/customer/banners') return ok(empty ? [] : banners);
    if (path === '/customer/categories') return ok(empty ? [] : categories);
    if (path === '/customer/products') {
      const categoryId = url.searchParams.get('categoryId');
      const list = products.filter((p) => !categoryId || p.categoryId === categoryId);
      return page(empty ? [] : list);
    }
    if (['/customer/products/new-arrivals', '/customer/products/best-sellers', '/customer/products/recommended'].includes(path)) {
      return ok(empty ? [] : products.slice(0, 6));
    }
    const detail = /^\/customer\/products\/([^/]+)$/.exec(path);
    if (detail) {
      const product = productDetail(decodeURIComponent(detail[1] as string));
      return product ? ok(product) : failure(404, 'RESOURCE_NOT_FOUND', 'Product not found');
    }
    return failure(404, 'ROUTE_NOT_FOUND', 'Route not found');
  };
}

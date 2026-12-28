/** Present in every mock build and in no dev or prod build; `pnpm test:mock-exclusion` scans for it. */
export const MOCK_MARKER = 'niche-mock-data-marker';

/** `ok` returns data, `empty` returns empty lists, `error` returns a server error, `slow` delays then returns data. */
export type MockScenario = 'ok' | 'empty' | 'error' | 'slow';

export const SLOW_MS = 1500;

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

export const ok = (data: unknown, meta?: unknown) => json({ success: true, data, ...(meta ? { meta } : {}), message: 'OK' });

export const failure = (status: number, code: string, message: string, details: unknown[] = []) =>
  json({ success: false, error: { code, message, details }, requestId: 'mock-request' }, status);

export const page = (items: unknown[], pageNumber = 1, limit = 20) => {
  const start = (pageNumber - 1) * limit;
  return ok(items.slice(start, start + limit), { page: pageNumber, limit, total: items.length, totalPages: Math.ceil(items.length / limit) });
};

export interface MockContext {
  request: Request;
  url: URL;
  /** Values of `:name` segments in the route pattern, already decoded. */
  params: Record<string, string>;
  query: URLSearchParams;
  scenario: MockScenario;
  /** JSON body of the request, or `null` when there is none. */
  body: () => Promise<unknown>;
}

export type MockHandler = (context: MockContext) => Response | Promise<Response>;

export interface MockRoute {
  method: string;
  pattern: string;
  handler: MockHandler;
}

/** Routes are matched in order: declare static paths before `:param` paths that could shadow them. */
export const route = (method: string, pattern: string, handler: MockHandler): MockRoute => ({ method, pattern, handler });

function match(pattern: string, path: string): Record<string, string> | null {
  const expected = pattern.split('/');
  const actual = path.split('/');
  if (expected.length !== actual.length) return null;
  const params: Record<string, string> = {};
  for (const [index, part] of expected.entries()) {
    const value = actual[index] as string;
    if (part.startsWith(':')) params[part.slice(1)] = decodeURIComponent(value);
    else if (part !== value) return null;
  }
  return params;
}

/**
 * A fetch that follows the API contract without a backend. Apps own their routes and fixtures; this
 * engine only matches routes and applies the scenario (`error` fails everything except `/health`).
 */
export function createMockFetch(routes: MockRoute[], scenario: MockScenario = 'ok'): typeof fetch {
  const all = [route('GET', '/health', () => ok({ status: 'ok', uptimeSeconds: 1 })), ...routes];
  return async (input, init) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    const path = url.pathname.replace(/^\/api\/v1/, '');
    if (scenario === 'slow') await new Promise((resolve) => setTimeout(resolve, SLOW_MS));
    if (scenario === 'error' && path !== '/health') {
      return failure(500, 'INTERNAL_ERROR', 'Something went wrong. Please try again.');
    }
    for (const candidate of all) {
      if (candidate.method !== request.method) continue;
      const params = match(candidate.pattern, path);
      if (!params) continue;
      const body = () => request.clone().json().catch(() => null) as Promise<unknown>;
      return candidate.handler({ request, url, params, query: url.searchParams, scenario, body });
    }
    return failure(404, 'ROUTE_NOT_FOUND', 'Route not found');
  };
}

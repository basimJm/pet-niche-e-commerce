import { createClient, createSession, createTransport, unwrap, type Session } from '@niche/api-client';
import type { CustomerPaths } from '@niche/api-client';
import type { Locale } from '@niche/core';
import { config } from './config';
import { loadMockFetch } from './mock-loader';

const MOCK_BASE_URL = 'http://mock.local';
const baseUrl = () => config.apiBaseUrl ?? MOCK_BASE_URL;

/** Structural catalog data changes rarely: short, tagged revalidation. */
export const CATALOG_REVALIDATE_SECONDS = 60;
export const CATALOG_TAG = 'catalog';

export type Cache = 'catalog' | 'fresh';
export type ApiClient = ReturnType<typeof createClient<CustomerPaths>>;

/** Client for server components: no session, caching per docs/caching.md. */
export async function serverClient(locale: Locale, cache: Cache): Promise<ApiClient> {
  const scenario = (process.env.MOCK_SCENARIO ?? 'ok') as 'ok' | 'empty' | 'error' | 'slow';
  const fetchImpl = await loadMockFetch(scenario);
  const transport = createTransport({
    baseUrl: baseUrl(),
    timeoutMs: config.requestTimeoutMs,
    getLocale: () => locale,
    ...(fetchImpl ? { fetchImpl } : {}),
    init: cache === 'fresh' ? { cache: 'no-store' } : ({ next: { revalidate: CATALOG_REVALIDATE_SECONDS, tags: [CATALOG_TAG] } } as RequestInit),
  });
  return createClient<CustomerPaths>({ baseUrl: baseUrl(), fetch: transport });
}

export interface BrowserApi {
  client: ApiClient;
  session: Session;
  setLocale(locale: Locale): void;
}

let browserApi: BrowserApi | null = null;

/** The mock fetch (mock builds only) or the real one, resolved on first use. */
const lazyFetch = (): typeof fetch => {
  let resolved: Promise<typeof fetch | undefined> | null = null;
  return async (input, init) => {
    resolved ??= loadMockFetch();
    return ((await resolved) ?? fetch)(input, init);
  };
};

/** One client per tab: the access token lives in memory inside the session, never in storage. */
export function getBrowserApi(locale: Locale): BrowserApi {
  if (browserApi) {
    browserApi.setLocale(locale);
    return browserApi;
  }
  let current = locale;
  const fetchImpl = lazyFetch();
  const common = { baseUrl: baseUrl(), timeoutMs: config.requestTimeoutMs, getLocale: () => current, fetchImpl };
  const plain = createClient<CustomerPaths>({ baseUrl: baseUrl(), fetch: createTransport(common) });
  const session = createSession(async () => {
    try {
      return (await unwrap(plain.POST('/api/v1/customer/auth/refresh'))).accessToken;
    } catch {
      return null;
    }
  });
  const client = createClient<CustomerPaths>({ baseUrl: baseUrl(), fetch: createTransport({ ...common, session }) });
  browserApi = { client, session, setLocale: (next) => void (current = next) };
  return browserApi;
}

export function resetBrowserApi(): void {
  browserApi = null;
}

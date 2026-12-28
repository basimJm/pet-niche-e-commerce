import { createClient, createSession, createTransport, unwrap, unwrapPage } from '@niche/api-client';
import type { AdminPaths } from '@niche/api-client';
import type { Locale } from '@niche/core';
import type { AdminGateway, AuthGateway, Query } from '../application/ports';
import { config } from './config';
import { loadMockFetch, scenarioFromCookie } from './mock-loader';

const MOCK_BASE_URL = 'http://mock.local';
const API_PREFIX = '/api/v1/admin';
const baseUrl = config.apiBaseUrl ?? MOCK_BASE_URL;

let locale: Locale = config.defaultLocale;
export const setApiLocale = (next: Locale): void => {
  locale = next;
};

let mock: Promise<typeof fetch | undefined> | undefined;
/** Forgets the chosen mock scenario so the next call reads the cookie again (tests and the scenario switcher). */
export const resetMock = (): void => {
  mock = undefined;
};

const lazyFetch: typeof fetch = async (input, init) => {
  mock ??= loadMockFetch(scenarioFromCookie(document.cookie));
  return ((await mock) ?? fetch)(input, init);
};

const bare = createClient<AdminPaths>({ baseUrl, fetch: createTransport({ baseUrl, timeoutMs: config.requestTimeoutMs, getLocale: () => locale, fetchImpl: lazyFetch }) });

/** The access token lives in this closure only; the refresh token is an httpOnly cookie the browser sends. */
export const session = createSession(async () => {
  try {
    return (await unwrap(bare.POST('/api/v1/admin/auth/refresh'))).accessToken;
  } catch {
    return null;
  }
});

const client = createClient<AdminPaths>({
  baseUrl,
  fetch: createTransport({ baseUrl, timeoutMs: config.requestTimeoutMs, getLocale: () => locale, session, fetchImpl: lazyFetch }),
});

// Admin paths are chosen at run time, so the typed client is addressed through one loosely typed door.
type Loose = Record<'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE', (path: string, init?: object) => Promise<{ data?: never; error?: unknown; response: Response }>>;
const loose = client as unknown as Loose;
const url = (path: string) => `${API_PREFIX}${path}`;
const params = (query?: Query) => ({ params: { query } });

export const adminGateway: AdminGateway = {
  list: (path, query) => unwrapPage(loose.GET(url(path), params(query))),
  get: (path, query) => unwrap(loose.GET(url(path), params(query))),
  send: (method, path, body) => unwrap(loose[method](url(path), body === undefined ? {} : { body })),
  upload: (method, path, file) => {
    const form = new FormData();
    form.set('file', file);
    return unwrap(loose[method](url(path), { body: form, bodySerializer: (value: unknown) => value }));
  },
};

export const authGateway: AuthGateway = {
  async login(email, password) {
    const result = await unwrap(bare.POST('/api/v1/admin/auth/login', { body: { email, password } }));
    session.setToken(result.accessToken);
    return result.admin;
  },
  async restore() {
    if ((await session.refresh()) === null) return null;
    return unwrap(client.GET('/api/v1/admin/auth/me'));
  },
  async logout() {
    try {
      await unwrap(client.POST('/api/v1/admin/auth/logout'));
    } finally {
      session.setToken(null);
    }
  },
};

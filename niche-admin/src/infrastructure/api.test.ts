// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { stubCookieJar } from '../testing/cookie-jar';
import { ApiError } from '@niche/core';
import { adminGateway, authGateway, resetMock, session, setApiLocale } from './api';

const signOut = async () => {
  await authGateway.logout().catch(() => undefined);
  document.cookie = 'admin_rt=; path=/; max-age=0';
  document.cookie = 'niche-mock-scenario=; path=/; max-age=0';
  resetMock();
};

beforeEach(async () => {
  stubCookieJar();
  await signOut();
});

describe('auth gateway', () => {
  it('rejects bad credentials with a typed error', async () => {
    await expect(authGateway.login('a@b.c', 'wrong')).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
  });

  it('logs in, keeps the token in memory, restores from the cookie and logs out', async () => {
    const admin = await authGateway.login('owner@example.test', 'mock-password');
    expect(admin.email).toBe('owner@example.test');
    expect(session.getToken()).toBe('mock-access-token');
    session.setToken(null);
    expect((await authGateway.restore())?.role).toBe('owner');
    await authGateway.logout();
    expect(session.getToken()).toBeNull();
    expect(await authGateway.restore()).toBeNull();
  });
});

describe('admin gateway', () => {
  it('lists, reads, writes and uploads with the bearer token and the chosen language', async () => {
    setApiLocale('ar');
    await authGateway.login('owner@example.test', 'mock-password');
    const page = await adminGateway.list<{ id: string }>('/categories', { page: 1, limit: 2 });
    expect(page.items).toHaveLength(2);
    expect(await adminGateway.get<{ id: string }>('/categories/category-1')).toMatchObject({ id: 'category-1' });
    expect(await adminGateway.get('/settings')).toHaveLength(4);
    await adminGateway.send('PATCH', '/categories/category-1', { sortOrder: 5 });
    expect(await adminGateway.send('POST', '/search/reconcile')).toHaveProperty('fixed');
    const file = new File([new Uint8Array(4)], 'a.png', { type: 'image/png' });
    const media = await adminGateway.upload<{ id: string }>('POST', '/media', file);
    expect(media.id).toBeTruthy();
    await expect(adminGateway.upload('PUT', '/media/nope/file', file)).rejects.toBeInstanceOf(ApiError);
  });

  it('follows the mock scenario cookie', async () => {
    await authGateway.login('owner@example.test', 'mock-password');
    document.cookie = 'niche-mock-scenario=error; path=/';
    resetMock();
    await expect(adminGateway.list('/orders')).rejects.toMatchObject({ status: 500 });
  });
});

describe('outside the mock build', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('falls back to the real network when the mock is not loaded', async () => {
    vi.stubEnv('NEXT_PUBLIC_APP_ENV', 'production');
    const real = vi.fn(async () => new Response(JSON.stringify({ data: {} }), { status: 200, headers: { 'content-type': 'application/json' } }));
    vi.stubGlobal('fetch', real);
    resetMock();
    await adminGateway.list('/categories').catch(() => undefined);
    expect(real).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});

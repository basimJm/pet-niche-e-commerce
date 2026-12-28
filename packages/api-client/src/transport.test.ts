import { describe, expect, it, vi } from 'vitest';
import { NetworkError } from '@niche/core';
import { createSession } from './session';
import { createTransport } from './transport';

const base = { baseUrl: 'http://x', timeoutMs: 1000, getLocale: () => 'en' as const };

describe('transport', () => {
  it('sends language, bearer token and cookies', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response('{}'));
    const session = createSession(async () => null);
    session.setToken('abc');
    await createTransport({ ...base, session, fetchImpl })('http://x/a');
    const sent = fetchImpl.mock.calls[0]?.[0] as Request;
    expect(sent.headers.get('Accept-Language')).toBe('en');
    expect(sent.headers.get('Authorization')).toBe('Bearer abc');
    expect(sent.credentials).toBe('include');
  });

  it('refreshes once on 401 and retries with the new token', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(new Response('{}', { status: 401 }))
      .mockResolvedValueOnce(new Response('{"ok":1}'));
    const session = createSession(async () => 'fresh');
    session.setToken('stale');
    const response = await createTransport({ ...base, session, fetchImpl })('http://x/a', { method: 'POST', body: '{"a":1}' });
    expect(response.status).toBe(200);
    const retry = fetchImpl.mock.calls[1] as unknown as [Request];
    expect(retry[0].headers.get('Authorization')).toBe('Bearer fresh');
  });

  it('returns the 401 when refresh fails, and does not refresh for guests', async () => {
    const fetchImpl = vi.fn().mockImplementation(async () => new Response('{}', { status: 401 }));
    const refresh = vi.fn().mockResolvedValue(null);
    const session = createSession(refresh);
    expect((await createTransport({ ...base, session, fetchImpl })('http://x/a')).status).toBe(401);
    expect(refresh).not.toHaveBeenCalled();
    session.setToken('t');
    expect((await createTransport({ ...base, session, fetchImpl })('http://x/a')).status).toBe(401);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect((await createTransport({ ...base, fetchImpl })('http://x/a')).status).toBe(401);
  });

  it('passes extra fetch options such as cache hints', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response('{}'));
    await createTransport({ ...base, fetchImpl, init: { cache: 'no-store' } })('http://x/a');
    expect(fetchImpl.mock.calls[0]?.[1]).toEqual({ cache: 'no-store' });
  });

  it('turns network failures into NetworkError', async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new TypeError('offline'));
    await expect(createTransport({ ...base, fetchImpl })('http://x/a')).rejects.toBeInstanceOf(NetworkError);
  });

  it('uses the global fetch by default', async () => {
    const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}'));
    await createTransport(base)('http://x/a');
    expect(spy).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });
});

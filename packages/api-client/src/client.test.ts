import { describe, expect, it } from 'vitest';
import { ApiError } from '@niche/core';
import { unwrap, unwrapPage } from './client';

const res = (status: number, statusText = '') => new Response('{}', { status, statusText });

describe('unwrap', () => {
  it('returns data of a successful envelope', async () => {
    expect(await unwrap(Promise.resolve({ data: { success: true as const, data: [1] }, response: res(200) }))).toEqual([1]);
  });

  it('throws an ApiError with code, details and requestId', async () => {
    const error = { success: false, error: { code: 'VALIDATION_FAILED', message: 'Bad', details: [{ field: 'phone', message: 'Invalid' }] }, requestId: 'r1' };
    const thrown = await unwrap(Promise.resolve({ error, response: res(422) })).catch((e: unknown) => e);
    expect(thrown).toBeInstanceOf(ApiError);
    expect(thrown).toMatchObject({ code: 'VALIDATION_FAILED', status: 422, requestId: 'r1' });
    expect((thrown as ApiError).fieldErrors()).toEqual({ phone: 'Invalid' });
  });

  it('falls back to UNKNOWN_ERROR for non-contract bodies', async () => {
    const a = await unwrap(Promise.resolve({ error: 'html', response: res(502, 'Bad Gateway') })).catch((e: unknown) => e);
    expect(a).toMatchObject({ code: 'UNKNOWN_ERROR', message: 'Bad Gateway', status: 502 });
    const b = await unwrap(Promise.resolve({ error: { error: { code: 'X' } }, response: res(500) })).catch((e: unknown) => e);
    expect(b).toMatchObject({ code: 'X', message: '' });
    const c = await unwrap(Promise.resolve({ error: null, response: res(500) })).catch((e: unknown) => e);
    expect(c).toMatchObject({ code: 'UNKNOWN_ERROR', message: 'Request failed' });
    const d = await unwrap(Promise.resolve({ error: { error: {} }, response: res(500, 'x') })).catch((e: unknown) => e);
    expect(d).toMatchObject({ code: 'UNKNOWN_ERROR' });
  });
});

describe('unwrapPage', () => {
  it('returns items with meta, and throws on failure', async () => {
    const meta = { page: 1, limit: 20, total: 1, totalPages: 1 };
    expect(await unwrapPage(Promise.resolve({ data: { success: true as const, data: ['a'], meta }, response: res(200) }))).toEqual({ items: ['a'], meta });
    await expect(unwrapPage(Promise.resolve({ response: res(500) }))).rejects.toBeInstanceOf(ApiError);
  });
});

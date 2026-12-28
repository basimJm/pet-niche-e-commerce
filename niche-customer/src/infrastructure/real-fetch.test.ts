import { expect, it, vi } from 'vitest';
import { getBrowserApi } from './http';

vi.mock('./mock-loader', () => ({ loadMockFetch: async () => undefined }));

it('uses the platform fetch when no mock adapter is loaded', async () => {
  const platform = vi.fn(async () => new Response(JSON.stringify({ success: true, data: { ok: true } }), { status: 200, headers: { 'content-type': 'application/json' } }));
  vi.stubGlobal('fetch', platform);
  await getBrowserApi('en').client.GET('/api/v1/customer/banners');
  expect(platform).toHaveBeenCalled();
});

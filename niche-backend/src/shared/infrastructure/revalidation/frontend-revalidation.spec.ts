import type { Outbox } from '../../application/outbox.js';
import { FrontendRevalidation } from './frontend-revalidation.js';

const config = (url?: string) => ({ get: () => url }) as never;

describe('FrontendRevalidation', () => {
  it('records nothing while REVALIDATE_URL is not set', async () => {
    const append = vi.fn();
    await new FrontendRevalidation(config(), { append } as unknown as Outbox).request('banners');
    expect(append).not.toHaveBeenCalled();
  });

  it('records an event per scope when enabled', async () => {
    const append = vi.fn();
    await new FrontendRevalidation(config('https://store.test/api/revalidate'), { append } as unknown as Outbox).request('products');
    expect(append).toHaveBeenCalledWith('frontend.revalidate', 'products');
  });

  it('requestSafely swallows a failure to write the event', async () => {
    const append = vi.fn().mockRejectedValue(new Error('mongo down'));
    await expect(new FrontendRevalidation(config('https://store.test/x'), { append } as unknown as Outbox).requestSafely('pages')).resolves.toBeUndefined();
  });
});

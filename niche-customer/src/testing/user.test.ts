import { describe, expect, it } from 'vitest';
import { pendingRequests, trackRequest } from './pending';
import { flush } from './user';

describe('flush', () => {
  it('waits for tracked requests and the minimum time', async () => {
    const started = Date.now();
    let settled = false;
    void trackRequest(new Promise((resolve) => setTimeout(resolve, 30)).then(() => (settled = true)));
    expect(pendingRequests()).toBe(1);
    await flush(50);
    expect(settled).toBe(true);
    expect(pendingRequests()).toBe(0);
    expect(Date.now() - started).toBeGreaterThanOrEqual(45);
  });

  it('fails loudly instead of hanging when a request never settles', async () => {
    void trackRequest(new Promise(() => undefined));
    await expect(flush(0, 40)).rejects.toThrow('still pending after 40 ms');
  });
});

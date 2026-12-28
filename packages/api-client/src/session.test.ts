import { describe, expect, it, vi } from 'vitest';
import { createSession } from './session';

describe('session', () => {
  it('shares one refresh between concurrent callers and stores the token', async () => {
    const refresh = vi.fn().mockResolvedValue('t2');
    const session = createSession(refresh);
    const [a, b] = await Promise.all([session.refresh(), session.refresh()]);
    expect([a, b, session.getToken()]).toEqual(['t2', 't2', 't2']);
    expect(refresh).toHaveBeenCalledTimes(1);
    await session.refresh();
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it('clears the token when refresh fails or returns null', async () => {
    const session = createSession(vi.fn().mockRejectedValue(new Error('x')));
    session.setToken('old');
    expect(await session.refresh()).toBeNull();
    expect(session.getToken()).toBeNull();
  });
});

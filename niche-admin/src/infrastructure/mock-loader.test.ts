import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadMockFetch, scenarioFromCookie } from './mock-loader';

afterEach(() => vi.unstubAllEnvs());

describe('mock loader', () => {
  it('reads the scenario cookie and falls back to ok', () => {
    expect(scenarioFromCookie('a=1; niche-mock-scenario=empty')).toBe('empty');
    expect(scenarioFromCookie('niche-mock-scenario=weird')).toBe('ok');
    expect(scenarioFromCookie('')).toBe('ok');
  });

  it('loads the mock fetch only in the mock environment', async () => {
    expect(await loadMockFetch('ok')).toBeTypeOf('function');
    vi.stubEnv('NEXT_PUBLIC_APP_ENV', 'production');
    expect(await loadMockFetch('ok')).toBeUndefined();
  });
});

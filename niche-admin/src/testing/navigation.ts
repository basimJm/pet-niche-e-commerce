import { vi } from 'vitest';

/** Stand-in for next/navigation in component tests: set `pathname`, read `router.replace` calls. */
export const navigationMock = {
  pathname: '/en',
  router: { replace: vi.fn(), push: vi.fn() },
  reset() {
    this.pathname = '/en';
    this.router.replace.mockClear();
    this.router.push.mockClear();
  },
};

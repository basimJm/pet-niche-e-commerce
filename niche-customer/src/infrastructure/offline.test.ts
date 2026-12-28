import { expect, it, vi } from 'vitest';
import { createBrowserServices } from './browser-services';
import { getBrowserApi } from './http';

vi.mock('./mock-loader', () => ({
  loadMockFetch: async () => async () => {
    throw new TypeError('offline');
  },
}));

it('forgets the access token on logout even when the server cannot be reached', async () => {
  const services = createBrowserServices('en');
  const { session } = getBrowserApi('en');
  session.setToken('token');
  await expect(services.auth.logout()).rejects.toMatchObject({ name: 'NetworkError' });
  await expect(services.auth.logoutAll()).rejects.toMatchObject({ name: 'NetworkError' });
  expect(await services.auth.restore()).toBeNull();
});

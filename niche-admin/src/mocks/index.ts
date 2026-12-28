import type { MockScenario } from '@niche/api-client/mocks';
import { createAdminMockFetch } from './routes';

export { MOCK_PASSWORD, ADMIN } from './seed';
export { ACCESS_TOKEN } from './routes';

export function createMockAdminFetch(scenario: MockScenario = 'ok'): typeof fetch {
  return createAdminMockFetch(scenario);
}

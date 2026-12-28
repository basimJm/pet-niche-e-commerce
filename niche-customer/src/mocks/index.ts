import { createMockFetch, type MockScenario } from '@niche/api-client/mocks';
import { customerRoutes } from './routes';

export function createCustomerMockFetch(scenario: MockScenario = 'ok'): typeof fetch {
  return createMockFetch(customerRoutes(), scenario);
}

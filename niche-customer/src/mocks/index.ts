import { createMockFetch, type MockScenario } from '@niche/api-client/mocks';
import { customerRoutes } from './routes';
import { browserScenario } from './state';

export { browserScenario };

/** In the browser, the `error` scenario keeps sign-in working so private screens can show their own error states. */
export function createCustomerMockFetch(scenario: MockScenario = 'ok'): typeof fetch {
  const engine = createMockFetch(customerRoutes(), scenario);
  if (scenario !== 'error' || typeof window === 'undefined') return engine;
  const working = createMockFetch(customerRoutes(), 'ok');
  return (input, init) => (new Request(input, init).url.includes('/customer/auth/') ? working(input, init) : engine(input, init));
}

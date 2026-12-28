import type { MockScenario } from '@niche/api-client/mocks';

/**
 * The only place that may import mocks. `NEXT_PUBLIC_APP_ENV` is replaced at build time, so in dev and prod
 * builds the condition is a constant `false` and the bundler drops the import. A test checks the built output.
 */
export async function loadMockFetch(scenario?: MockScenario): Promise<typeof fetch | undefined> {
  if (process.env.NEXT_PUBLIC_APP_ENV !== 'mock') return undefined;
  const mocks = await import('@/mocks');
  return mocks.createCustomerMockFetch(scenario ?? mocks.browserScenario());
}

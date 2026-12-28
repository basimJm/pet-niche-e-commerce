import type { MockScenario } from '@niche/api-client/mocks';

const SCENARIOS: MockScenario[] = ['ok', 'empty', 'error', 'slow'];
export const SCENARIO_COOKIE = 'niche-mock-scenario';

/** Reads the scenario a test or a developer chose with the `niche-mock-scenario` cookie; `ok` by default. */
export function scenarioFromCookie(cookies: string): MockScenario {
  const value = cookies.split('; ').find((entry) => entry.startsWith(`${SCENARIO_COOKIE}=`))?.split('=')[1];
  return SCENARIOS.find((scenario) => scenario === value) ?? 'ok';
}

/**
 * The only place that may import mocks. `NEXT_PUBLIC_APP_ENV` is replaced at build time, so in dev and prod
 * builds the condition is a constant `false` and the bundler drops the import. A test checks the built output.
 */
export async function loadMockFetch(scenario: MockScenario): Promise<typeof fetch | undefined> {
  if (process.env.NEXT_PUBLIC_APP_ENV !== 'mock') return undefined;
  const { createMockAdminFetch } = await import('@/mocks');
  return createMockAdminFetch(scenario);
}

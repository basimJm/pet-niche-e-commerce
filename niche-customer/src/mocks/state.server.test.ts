// @vitest-environment node
import { expect, it } from 'vitest';
import { browserScenario, getState, mutate, resetState } from './state';

it('keeps the state in memory on the server', () => {
  resetState();
  expect(getState().orders.length).toBeGreaterThan(0);
  mutate((state) => void (state.counter = 5));
  expect(getState().counter).toBe(6 - 1);
  expect(browserScenario()).toBe('ok');
});

import { expect, it } from 'vitest';
import { browserScenario, getState, mutate, resetState } from './state';

it('remembers the scenario asked for in the URL and ignores unknown ones', () => {
  window.sessionStorage.clear();
  window.history.pushState({}, '', '/?mock=empty');
  expect(browserScenario()).toBe('empty');
  window.history.pushState({}, '', '/?mock=nope');
  expect(browserScenario()).toBe('empty');
  window.sessionStorage.setItem('niche-mock-scenario', 'junk');
  window.history.pushState({}, '', '/');
  expect(browserScenario()).toBe('ok');
});

it('seeds, persists and reloads the state from session storage', () => {
  window.sessionStorage.clear();
  window.sessionStorage.setItem('niche-mock-scenario', 'empty');
  expect(getState().orders).toEqual([]);
  mutate((state) => void (state.counter = 7));
  expect(getState().counter).toBe(7);
  resetState();
  expect(window.sessionStorage.getItem('niche-mock-state')).toBeNull();
});

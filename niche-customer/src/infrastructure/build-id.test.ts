import { expect, it } from 'vitest';
import { BUILD_ID, VERSION_PATH } from './build-id';

it('falls back to a dev build id outside a production build', () => {
  expect(BUILD_ID).toBe('dev');
  expect(VERSION_PATH).toBe('/api/version');
});

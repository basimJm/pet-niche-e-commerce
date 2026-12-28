import { defaultBrand } from '@niche/core';
import { describe, expect, it } from 'vitest';
import { brand } from './brand';
import { config } from './config';

describe('config and brand', () => {
  it('uses the default brand and the mock environment from the test env', () => {
    expect(brand).toBe(defaultBrand);
    expect(config).toMatchObject({ appEnv: 'mock', apiBaseUrl: null, siteUrl: 'http://localhost:3200', currency: 'JOD' });
  });
});

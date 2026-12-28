import { assertSeedAllowed, seedDecision } from './seed-guard.js';

describe('seed guard', () => {
  it('refuses to run in production', () => {
    expect(() => assertSeedAllowed({ NODE_ENV: 'production' }, true)).toThrow(/production/);
  });

  it('refuses without the fixed dev OTP', () => {
    expect(() => assertSeedAllowed({ NODE_ENV: 'development' }, false)).toThrow(/OTP_FIXED_CODE_ENABLED/);
  });

  it('allows development', () => {
    expect(() => assertSeedAllowed({ NODE_ENV: 'development' }, true)).not.toThrow();
  });

  it('is idempotent: skips a seeded database and refuses a half-filled one', () => {
    expect(seedDecision({ products: 0, orders: 0, other: 0 })).toBe('seed');
    expect(seedDecision({ products: 16, orders: 14, other: 50 })).toBe('skip');
    expect(seedDecision({ products: 0, orders: 0, other: 3 })).toBe('dirty');
  });
});

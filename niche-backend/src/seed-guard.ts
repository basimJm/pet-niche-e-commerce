/** Throws unless it is safe to seed; runs before the application (and its database connection) starts. */
export function assertSeedAllowed(env: { NODE_ENV: string }, fixedOtp: boolean): void {
  if (env.NODE_ENV === 'production') throw new Error('Refusing to seed: NODE_ENV is production. The seed is for development only.');
  if (!fixedOtp) throw new Error('The seed signs in customers with the fixed OTP code; set OTP_FIXED_CODE_ENABLED=true in the dev environment.');
}

/** What an existing database looks like to the seed: seeded already (skip), dirty (refuse) or empty (seed). */
export function seedDecision(counts: { products: number; orders: number; other: number }): 'seed' | 'skip' | 'dirty' {
  if (counts.products > 0 || counts.orders > 0) return 'skip';
  return counts.other > 0 ? 'dirty' : 'seed';
}

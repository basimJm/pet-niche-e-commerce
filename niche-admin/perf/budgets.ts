/** Performance budgets for the admin (Lighthouse, mobile emulation, production mock build). Raise only with a reason. */
export const PORT = 3203;

export const BUDGETS = {
  /** Lighthouse category scores, 0 to 1. */
  scores: { performance: 0.9, accessibility: 0.95, 'best-practices': 0.9 },
  /** Lab metrics in milliseconds (CLS is unitless). */
  metrics: { 'largest-contentful-paint': 2500, 'total-blocking-time': 300, 'cumulative-layout-shift': 0.1, 'first-contentful-paint': 1800 },
  /** First-load JavaScript transferred for one page, in bytes. */
  scriptBytes: 400 * 1024,
} as const;

/** Pages measured; the mock refresh cookie signs the visitor in. */
export const PAGES = ['/en/login', '/en', '/en/orders', '/en/products', '/ar/customers'] as const;

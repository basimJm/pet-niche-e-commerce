/** Every UI limit and timing in one place. Nothing else in the app hardcodes these. */
export const settings = {
  catalogPageSize: 12,
  reviewsPageSize: 5,
  listPageSize: 10,
  newArrivalsLimit: 8,
  sitemapPageSize: 5000,
  searchPageSize: 12,
  /** The wishlist is loaded once for heart states; the API caps `limit` at 100. */
  wishlistIdsLimit: 100,
  searchDebounceMs: 250,
  searchMinLength: 2,
  searchMaxLength: 100,
  suggestionsLimit: 5,
  otpLength: 6,
  /** Used when the API does not say how long a resend cooldown lasts. */
  resendFallbackSeconds: 60,
  quantityFallbackMax: 10,
  /** Shown in the UI only; the API enforces the real limit (ADDRESS_LIMIT_REACHED). */
  addressLimit: 10,
  toastMs: 4000,
  versionPollMs: 60_000,
  /** Price filter inputs are in major units (JOD); the API wants fils. */
  filsPerUnit: 1000,
  sortOptions: ['-createdAt', 'price', '-price'] as const,
} as const;

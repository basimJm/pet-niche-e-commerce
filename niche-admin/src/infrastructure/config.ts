import { loadConfig } from '@niche/core';

// Next.js inlines only literal `process.env.NEXT_PUBLIC_*` reads, so each variable is listed here.
export const config = loadConfig({
  APP_ENV: process.env.NEXT_PUBLIC_APP_ENV,
  API_BASE_URL: process.env.NEXT_PUBLIC_API_BASE_URL,
  SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
  DEFAULT_LOCALE: process.env.NEXT_PUBLIC_DEFAULT_LOCALE,
});

/** UI limits in one place so no screen hardcodes them. */
export const ui = {
  toastMs: 5000,
  pageSize: 20,
  maxUploadBytes: 5 * 1024 * 1024,
  recentDays: 30,
  recentOrders: 6,
  orderChips: ['NEW', 'CONFIRMED', 'PREPARING', 'ON_DELIVERY', 'DELIVERED', 'CANCELLED'],
  maxChartRows: 8,
  optionsLimit: 100,
  versionPollMs: 60_000,
  whatsappUrl: 'https://wa.me/',
} as const;

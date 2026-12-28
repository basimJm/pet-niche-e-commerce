import { loadConfig } from '@niche/core';

// Next.js inlines only literal `process.env.NEXT_PUBLIC_*` reads, so each variable is listed here.
export const config = loadConfig({
  APP_ENV: process.env.NEXT_PUBLIC_APP_ENV,
  API_BASE_URL: process.env.NEXT_PUBLIC_API_BASE_URL,
  SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
  DEFAULT_LOCALE: process.env.NEXT_PUBLIC_DEFAULT_LOCALE,
});

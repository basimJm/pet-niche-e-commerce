import { z } from 'zod';
import { LOCALES } from './locale';

export const APP_ENVS = ['mock', 'dev', 'prod'] as const;
export type AppEnv = (typeof APP_ENVS)[number];

const url = z.url();

const schema = z
  .object({
    APP_ENV: z.enum(APP_ENVS),
    API_BASE_URL: url.optional(),
    SITE_URL: url,
    DEFAULT_LOCALE: z.enum(LOCALES).default('ar'),
    CURRENCY: z.string().length(3).default('JOD'),
    CURRENCY_FRACTION_DIGITS: z.coerce.number().int().min(0).max(3).default(3),
    TIME_ZONE: z.string().default('Asia/Amman'),
    REQUEST_TIMEOUT_MS: z.coerce.number().int().positive().default(15000),
  })
  .refine((env) => env.APP_ENV === 'mock' || env.API_BASE_URL !== undefined, {
    path: ['API_BASE_URL'],
    message: 'API_BASE_URL is required when APP_ENV is dev or prod',
  });

export interface AppConfig {
  appEnv: AppEnv;
  apiBaseUrl: string | null;
  siteUrl: string;
  defaultLocale: (typeof LOCALES)[number];
  currency: string;
  currencyFractionDigits: number;
  timeZone: string;
  requestTimeoutMs: number;
}

/** Validates the environment once and returns typed settings. Throws a readable error when invalid. */
export function loadConfig(env: Record<string, string | undefined>): AppConfig {
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid environment: ${issues}`);
  }
  const v = parsed.data;
  return {
    appEnv: v.APP_ENV,
    apiBaseUrl: v.API_BASE_URL ?? null,
    siteUrl: v.SITE_URL,
    defaultLocale: v.DEFAULT_LOCALE,
    currency: v.CURRENCY,
    currencyFractionDigits: v.CURRENCY_FRACTION_DIGITS,
    timeZone: v.TIME_ZONE,
    requestTimeoutMs: v.REQUEST_TIMEOUT_MS,
  };
}

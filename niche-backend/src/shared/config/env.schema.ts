import { isIP } from 'node:net';
import { z } from 'zod';

const bool = z
  .enum(['true', 'false', '1', '0'])
  .transform((v) => v === 'true' || v === '1');

const positiveInt = z.coerce.number().int().positive();

const csv = z
  .string()
  .transform((v) =>
    v
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  );

/** Express "trust proxy": `false`, `true` or the number of proxy hops. */
const trustProxy = z
  .string()
  .transform((v, ctx) => {
    if (v === 'true') return true;
    if (v === 'false') return false;
    const n = Number(v);
    if (Number.isInteger(n) && n >= 0) return n;
    ctx.addIssue({ code: 'custom', message: 'must be true, false or an integer' });
    return z.NEVER;
  });

/** Parses `ip` or `ip/prefix`; null when it is neither. */
export function parseCidr(value: string): { address: string; prefix: number | null; family: 'ipv4' | 'ipv6' } | null {
  const [address = '', rawPrefix, ...rest] = value.split('/');
  const version = isIP(address);
  if (!version || rest.length) return null;
  const family = version === 4 ? 'ipv4' : 'ipv6';
  if (rawPrefix === undefined) return { address, prefix: null, family };
  const prefix = Number(rawPrefix);
  const max = version === 4 ? 32 : 128;
  return /^\d+$/.test(rawPrefix) && prefix <= max ? { address, prefix, family } : null;
}

const secret = z.string().min(32, 'must be at least 32 characters');
const optionalString = z.string().min(1).optional();

const shape = {
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: positiveInt.default(3000),
  BRAND_NAME_AR: z.string().min(1),
  BRAND_NAME_EN: z.string().min(1),
  DEFAULT_LANGUAGE: z.enum(['ar', 'en']).default('ar'),

  MONGODB_URI: z.string().regex(/^mongodb(\+srv)?:\/\//, 'must be a MongoDB URI'),
  MONGODB_REQUIRE_REPLICA_SET: bool.default(true),
  MONGODB_SERVER_SELECTION_TIMEOUT_MS: positiveInt.default(5000),

  REDIS_URL: z.string().regex(/^rediss?:\/\//, 'must be a Redis URL'),
  REDIS_CONNECT_TIMEOUT_MS: positiveInt.default(5000),

  CORS_ORIGINS: csv.default(() => []),
  TRUST_PROXY: trustProxy.default(() => false),
  BODY_LIMIT: z.string().min(1).default('1mb'),
  /** Unset: on outside production, off in production (see AppConfig.swaggerEnabled). */
  SWAGGER_ENABLED: bool.optional(),
  /** `cloudflare`: take the client IP from CF-Connecting-IP, but only when the connection comes from TRUSTED_PROXY_CIDRS. */
  TRUSTED_PROXY_MODE: z.enum(['none', 'cloudflare']).default('none'),
  TRUSTED_PROXY_CIDRS: csv.default(() => []),

  LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
    .default('info'),
  LOG_PRETTY: bool.default(false),

  PAGINATION_DEFAULT_LIMIT: positiveInt.default(20),
  PAGINATION_MAX_LIMIT: positiveInt.default(100),

  DEFAULT_PHONE_COUNTRY: z.string().length(2).toUpperCase().default('JO'),
  MAX_ADDRESSES_PER_CUSTOMER: positiveInt.default(10),
  RELATED_PRODUCTS_LIMIT: positiveInt.default(8),
  // Home-page lists. The sales window itself is the admin setting `catalog.bestSellersWindowDays` (this is its default).
  BEST_SELLERS_WINDOW_DAYS: positiveInt.default(30),
  BEST_SELLERS_MAX_ITEMS: positiveInt.default(40),
  RECOMMENDED_MAX_ITEMS: positiveInt.default(40),
  MAX_PRODUCT_IMAGES: positiveInt.default(12),
  MAX_PRODUCT_VARIANTS: positiveInt.default(100),

  // `local` stores files on disk (development and tests only); `r2` uses Cloudflare R2.
  STORAGE_DRIVER: z.enum(['local', 'r2']).default('local'),
  STORAGE_LOCAL_DIR: z.string().min(1).default('storage/media'),
  // Public base URL (CDN) in front of the bucket; object keys are appended to it.
  MEDIA_PUBLIC_BASE_URL: z.string().url().default('http://localhost:3000/media'),
  R2_ENDPOINT: z.string().url().optional(),
  R2_ACCESS_KEY_ID: optionalString,
  R2_SECRET_ACCESS_KEY: optionalString,
  R2_BUCKET: optionalString,
  R2_REGION: z.string().min(1).default('auto'),
  STORAGE_TIMEOUT_MS: positiveInt.default(15000),
  CLOUDFLARE_API_BASE_URL: z.string().url().default('https://api.cloudflare.com/client/v4'),
  CLOUDFLARE_ZONE_ID: optionalString,
  CLOUDFLARE_API_TOKEN: optionalString,
  MEDIA_MAX_IMAGE_BYTES: positiveInt.default(5 * 1024 * 1024),
  MEDIA_MAX_VIDEO_BYTES: positiveInt.default(50 * 1024 * 1024),
  // Generated widths, `name:pixels` pairs; the largest is the biggest image served.
  MEDIA_IMAGE_SIZES: z
    .string()
    .regex(/^[a-z]+:\d+(,[a-z]+:\d+)*$/, 'must look like thumb:200,medium:600,large:1200')
    .default('thumb:200,medium:600,large:1200'),
  MEDIA_ORPHAN_TTL_HOURS: positiveInt.default(24),
  MEDIA_CLEANUP_INTERVAL_MINUTES: positiveInt.default(360),

  TYPESENSE_HOST: z.string().min(1).default('127.0.0.1'),
  TYPESENSE_PORT: positiveInt.default(8108),
  TYPESENSE_PROTOCOL: z.enum(['http', 'https']).default('http'),
  TYPESENSE_API_KEY: z.string().min(8, 'must be at least 8 characters'),
  // Prepended to every collection and alias; use a different prefix per environment on a shared server.
  TYPESENSE_COLLECTION_PREFIX: z.string().regex(/^[a-z0-9_]+$/, 'lowercase letters, digits and _ only').default('niche_'),
  TYPESENSE_TIMEOUT_MS: positiveInt.default(3000),
  SEARCH_MIN_QUERY_LENGTH: positiveInt.default(2),
  SEARCH_MAX_QUERY_LENGTH: positiveInt.default(100),
  SEARCH_NUM_TYPOS: z.coerce.number().int().min(0).max(2).default(2),
  SEARCH_SUGGESTIONS_LIMIT: positiveInt.default(8),
  SEARCH_RECENT_LIMIT: positiveInt.default(10),
  SEARCH_POPULAR_LIMIT: positiveInt.default(10),
  // Default for the rolling popular-searches window; admins can change it in settings.
  SEARCH_POPULAR_WINDOW_DAYS: positiveInt.default(30),
  SEARCH_SYNC_ATTEMPTS: positiveInt.default(8),
  SEARCH_SYNC_BACKOFF_MS: positiveInt.default(2000),
  SEARCH_REINDEX_BATCH_SIZE: positiveInt.default(200),
  // Changes made this long before a rebuild started are replayed into the new index too (clock skew margin).
  SEARCH_REINDEX_REPLAY_MARGIN_SECONDS: positiveInt.default(60),
  // Compares MongoDB with Typesense and repairs missing, outdated and extra documents.
  SEARCH_RECONCILE_INTERVAL_MINUTES: positiveInt.default(60),
  // Sync health is "degraded" when the oldest unprocessed change is older than this.
  SEARCH_SYNC_LAG_WARN_SECONDS: positiveInt.default(60),
  // Delayed discount jobs fire this long after the boundary so the price is computed on the right side of it.
  SEARCH_DISCOUNT_JOB_BUFFER_MS: positiveInt.default(1000),
  SEARCH_ALERT_THROTTLE_MINUTES: positiveInt.default(30),
  JOB_ALERT_THROTTLE_MINUTES: positiveInt.default(30),
  DASHBOARD_TOP_ITEMS: positiveInt.default(10),
  DASHBOARD_DEFAULT_RANGE_DAYS: positiveInt.default(30),
  REPORT_TIMEZONE: z
    .string()
    .default('Asia/Amman')
    .refine((tz) => Intl.supportedValuesOf('timeZone').includes(tz) || tz === 'UTC', 'must be an IANA time zone'),

  // Transactional outbox: changes are written with the data and dispatched to queues by a poller.
  OUTBOX_POLL_INTERVAL_MS: positiveInt.default(1000),
  OUTBOX_BATCH_SIZE: positiveInt.default(100),
  // Dispatched but never processed (lost queue message) is re-dispatched after this long.
  OUTBOX_STALE_SECONDS: positiveInt.default(300),
  // Events whose job failed after all retries are re-dispatched after this long.
  OUTBOX_FAILED_RETRY_SECONDS: positiveInt.default(300),
  OUTBOX_RETENTION_DAYS: positiveInt.default(7),

  // Defaults for values admins can change in settings (stored in the database).
  CART_MAX_ITEM_QUANTITY: positiveInt.default(10),
  ORDER_MIN_VALUE: z.coerce.number().int().min(0).default(0),
  ORDER_NUMBER_PREFIX: z.string().min(1).max(10).default('ORD'),
  ORDER_NUMBER_PADDING: z.coerce.number().int().min(4).max(12).default(6),
  IDEMPOTENCY_TTL_HOURS: positiveInt.default(24),
  ORDER_JOB_ATTEMPTS: positiveInt.default(6),
  ORDER_JOB_BACKOFF_MS: positiveInt.default(2000),

  REVIEW_COMMENT_MAX_LENGTH: positiveInt.default(2000),
  NOTIFICATION_JOB_ATTEMPTS: positiveInt.default(6),
  NOTIFICATION_JOB_BACKOFF_MS: positiveInt.default(2000),
  /** Customers notified per batch when an offer is broadcast. */
  NOTIFICATION_BROADCAST_BATCH_SIZE: positiveInt.default(500),

  // `log` writes mails to the log instead of sending them (dev and tests only).
  MAIL_DRIVER: z.enum(['log', 'smtp']).default('log'),
  MAIL_FROM: z.string().min(3).optional(),
  SMTP_HOST: z.string().min(1).optional(),
  SMTP_PORT: positiveInt.default(587),
  SMTP_SECURE: bool.default(false),
  SMTP_USER: z.string().min(1).optional(),
  SMTP_PASSWORD: z.string().min(1).optional(),
  SMTP_TIMEOUT_MS: positiveInt.default(10000),
  // Receives operational alerts (failed sync jobs).
  ADMIN_ALERT_EMAIL: z.string().email().optional(),
  // Receives a mail for every new order; falls back to ADMIN_ALERT_EMAIL.
  ADMIN_ORDER_EMAIL: z.string().email().optional(),

  // Five independent secrets: a leak of one must not compromise another audience.
  CUSTOMER_JWT_SECRET: secret,
  CUSTOMER_REFRESH_SECRET: secret,
  ADMIN_JWT_SECRET: secret,
  ADMIN_REFRESH_SECRET: secret,
  REGISTRATION_JWT_SECRET: secret,
  OTP_HASH_SECRET: secret,
  CUSTOMER_ACCESS_TTL_SECONDS: positiveInt.default(900),
  CUSTOMER_REFRESH_TTL_SECONDS: positiveInt.default(90 * 24 * 3600),
  ADMIN_ACCESS_TTL_SECONDS: positiveInt.default(900),
  ADMIN_REFRESH_TTL_SECONDS: positiveInt.default(90 * 24 * 3600),
  REGISTRATION_TOKEN_TTL_SECONDS: positiveInt.default(900),
  // A refresh token reused within this window is treated as a concurrent request, not theft.
  REFRESH_GRACE_SECONDS: positiveInt.default(10),
  COOKIE_SECURE: bool.optional(),
  COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).default('lax'),
  COOKIE_DOMAIN: optionalString,

  OTP_TTL_SECONDS: positiveInt.default(300),
  OTP_MAX_ATTEMPTS: positiveInt.default(5),
  OTP_BLOCK_SECONDS: positiveInt.default(900),
  OTP_RESEND_SECONDS: positiveInt.default(60),
  OTP_HOURLY_CAP_PER_PHONE: positiveInt.default(5),
  OTP_HOURLY_CAP_PER_IP: positiveInt.default(20),
  OTP_FIXED_CODE_ENABLED: bool.default(false),
  OTP_FIXED_CODE: z.string().regex(/^\d{6}$/, 'must be 6 digits').default('123456'),
  ARQAM_BASE_URL: z.string().url().default('https://otp.arqam.tech/api'),
  ARQAM_API_KEY: optionalString,
  ARQAM_TIMEOUT_MS: positiveInt.default(5000),
  ARQAM_CONNECT_RETRIES: z.coerce.number().int().min(0).default(2),

  REVALIDATE_URL: z.string().url().optional(),
  REVALIDATE_SECRET: z.string().min(16, 'must be at least 16 characters').optional(),
  REVALIDATE_TIMEOUT_MS: positiveInt.default(5000),
  REVALIDATE_MAX_ATTEMPTS: positiveInt.default(5),

  ADMIN_LOGIN_MAX_ATTEMPTS: positiveInt.default(5),
  ADMIN_LOGIN_LOCK_SECONDS: positiveInt.default(900),
  ADMIN_SEED_EMAIL: z.string().email().optional(),
  ADMIN_SEED_PASSWORD: z.string().min(12).optional(),

  RATE_LIMIT_FAIL_OPEN: bool.default(true),
  RATE_LIMIT_DEFAULT_LIMIT: positiveInt.default(120),
  RATE_LIMIT_DEFAULT_TTL_SECONDS: positiveInt.default(60),
  RATE_LIMIT_AUTH_LIMIT: positiveInt.default(10),
  RATE_LIMIT_AUTH_TTL_SECONDS: positiveInt.default(60),
  RATE_LIMIT_OTP_LIMIT: positiveInt.default(5),
  RATE_LIMIT_OTP_TTL_SECONDS: positiveInt.default(60),
  RATE_LIMIT_SEARCH_LIMIT: positiveInt.default(30),
  RATE_LIMIT_SEARCH_TTL_SECONDS: positiveInt.default(60),
  RATE_LIMIT_ORDER_LIMIT: positiveInt.default(10),
  RATE_LIMIT_ORDER_TTL_SECONDS: positiveInt.default(60),
};

export const envSchema = z.object(shape).superRefine((env, ctx) => {
  if (env.TRUSTED_PROXY_MODE === 'cloudflare') {
    if (!env.TRUSTED_PROXY_CIDRS.length) {
      ctx.addIssue({ code: 'custom', path: ['TRUSTED_PROXY_CIDRS'], message: 'is required when TRUSTED_PROXY_MODE=cloudflare' });
    }
    for (const cidr of env.TRUSTED_PROXY_CIDRS) {
      if (!parseCidr(cidr)) ctx.addIssue({ code: 'custom', path: ['TRUSTED_PROXY_CIDRS'], message: `${cidr} is not an IP address or CIDR range` });
    }
  }
  if (env.REVALIDATE_URL && !env.REVALIDATE_SECRET) {
    ctx.addIssue({ code: 'custom', path: ['REVALIDATE_SECRET'], message: 'is required when REVALIDATE_URL is set' });
  }
  if (env.NODE_ENV === 'production' && env.REVALIDATE_URL && !env.REVALIDATE_URL.startsWith('https://')) {
    ctx.addIssue({ code: 'custom', path: ['REVALIDATE_URL'], message: 'must use https in production' });
  }
  if (env.PAGINATION_DEFAULT_LIMIT > env.PAGINATION_MAX_LIMIT) {
    ctx.addIssue({
      code: 'custom',
      path: ['PAGINATION_DEFAULT_LIMIT'],
      message: 'must not exceed PAGINATION_MAX_LIMIT',
    });
  }
  const secrets = [
    env.CUSTOMER_JWT_SECRET,
    env.CUSTOMER_REFRESH_SECRET,
    env.ADMIN_JWT_SECRET,
    env.ADMIN_REFRESH_SECRET,
    env.REGISTRATION_JWT_SECRET,
    env.OTP_HASH_SECRET,
  ];
  if (new Set(secrets).size !== secrets.length) {
    ctx.addIssue({
      code: 'custom',
      path: ['CUSTOMER_JWT_SECRET'],
      message: 'every secret must have a different value',
    });
  }
  if (!env.OTP_FIXED_CODE_ENABLED && !env.ARQAM_API_KEY) {
    ctx.addIssue({
      code: 'custom',
      path: ['ARQAM_API_KEY'],
      message: 'is required unless OTP_FIXED_CODE_ENABLED=true',
    });
  }
  if (env.STORAGE_DRIVER === 'r2') {
    for (const key of ['R2_ENDPOINT', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET'] as const) {
      if (!env[key]) {
        ctx.addIssue({ code: 'custom', path: [key], message: 'is required when STORAGE_DRIVER=r2' });
      }
    }
  }
  if (env.MAIL_DRIVER === 'smtp') {
    for (const key of ['SMTP_HOST', 'MAIL_FROM'] as const) {
      if (!env[key]) ctx.addIssue({ code: 'custom', path: [key], message: 'is required when MAIL_DRIVER=smtp' });
    }
  }
  if (env.NODE_ENV === 'production') {
    if (env.MAIL_DRIVER !== 'smtp') {
      ctx.addIssue({ code: 'custom', path: ['MAIL_DRIVER'], message: 'must be smtp in production' });
    }
    if (!env.ADMIN_ALERT_EMAIL) {
      ctx.addIssue({ code: 'custom', path: ['ADMIN_ALERT_EMAIL'], message: 'is required in production' });
    }
    if (env.STORAGE_DRIVER !== 'r2') {
      ctx.addIssue({
        code: 'custom',
        path: ['STORAGE_DRIVER'],
        message: 'must be r2 in production',
      });
    }
    if (!env.CLOUDFLARE_ZONE_ID || !env.CLOUDFLARE_API_TOKEN) {
      ctx.addIssue({
        code: 'custom',
        path: ['CLOUDFLARE_ZONE_ID'],
        message: 'CLOUDFLARE_ZONE_ID and CLOUDFLARE_API_TOKEN are required in production for cache purge',
      });
    }
    if (/change-?me/i.test(env.TYPESENSE_API_KEY)) {
      ctx.addIssue({
        code: 'custom',
        path: ['TYPESENSE_API_KEY'],
        message: 'placeholder key is not allowed in production',
      });
    }
    if (env.OTP_FIXED_CODE_ENABLED) {
      ctx.addIssue({
        code: 'custom',
        path: ['OTP_FIXED_CODE_ENABLED'],
        message: 'the fixed OTP code must never be enabled in production',
      });
    }
    if (secrets.some((value) => /change-?me/i.test(value))) {
      ctx.addIssue({
        code: 'custom',
        path: ['CUSTOMER_JWT_SECRET'],
        message: 'placeholder secrets are not allowed in production',
      });
    }
    if (env.COOKIE_SECURE === false) {
      ctx.addIssue({
        code: 'custom',
        path: ['COOKIE_SECURE'],
        message: 'must not be false in production',
      });
    }
    if (env.CORS_ORIGINS.includes('*')) {
      ctx.addIssue({
        code: 'custom',
        path: ['CORS_ORIGINS'],
        message: 'wildcard origin is not allowed in production',
      });
    }
    if (env.LOG_PRETTY) {
      ctx.addIssue({
        code: 'custom',
        path: ['LOG_PRETTY'],
        message: 'must be false in production',
      });
    }
  }
});

export type Env = z.infer<typeof envSchema>;

export type RateLimitProfile = 'DEFAULT' | 'AUTH' | 'OTP' | 'SEARCH' | 'ORDER';

/** Validates raw environment variables; throws one readable error listing every problem. */
export function parseEnv(raw: Record<string, unknown>): Env {
  const result = envSchema.safeParse(raw);
  if (result.success) return result.data;
  const lines = result.error.issues.map(
    (i) => `  - ${i.path.join('.') || '(root)'}: ${i.message}`,
  );
  throw new Error(`Invalid environment configuration:\n${lines.join('\n')}`);
}

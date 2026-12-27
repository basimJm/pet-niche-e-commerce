import { AppConfig } from '../shared/config/app-config.module.js';
import { parseEnv, type Env } from '../shared/config/env.schema.js';

const BASE = {
  NODE_ENV: 'test',
  BRAND_NAME_AR: 'متجر',
  BRAND_NAME_EN: 'Store',
  MONGODB_URI: 'mongodb://127.0.0.1:27018/x?replicaSet=rs0',
  REDIS_URL: 'redis://127.0.0.1:6380/15',
  CORS_ORIGINS: 'http://localhost:3001',
  CUSTOMER_JWT_SECRET: 'a'.repeat(32),
  CUSTOMER_REFRESH_SECRET: 'b'.repeat(32),
  ADMIN_JWT_SECRET: 'c'.repeat(32),
  ADMIN_REFRESH_SECRET: 'd'.repeat(32),
  REGISTRATION_JWT_SECRET: 'e'.repeat(32),
  OTP_HASH_SECRET: 'f'.repeat(32),
  OTP_FIXED_CODE_ENABLED: 'false',
  ARQAM_API_KEY: 'test-key',
  TYPESENSE_API_KEY: 'test-typesense-key',
};

/** Builds an AppConfig from validated defaults plus overrides, without touching process.env. */
export function fakeConfig(overrides: Record<string, string> = {}): AppConfig {
  const env = parseEnv({ ...BASE, ...overrides });
  return {
    get: <K extends keyof Env>(key: K) => env[key],
    cookieSecure: env.COOKIE_SECURE ?? env.NODE_ENV === 'production',
    isProduction: env.NODE_ENV === 'production',
  } as unknown as AppConfig;
}

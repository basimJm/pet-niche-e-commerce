import { AppConfig } from './app-config.module.js';
import { parseEnv, type Env } from './env.schema.js';

const valid = {
  BRAND_NAME_AR: 'متجر',
  BRAND_NAME_EN: 'Store',
  MONGODB_URI: 'mongodb://127.0.0.1:27018/x?replicaSet=rs0',
  REDIS_URL: 'redis://127.0.0.1:6380',
  CUSTOMER_JWT_SECRET: 'a'.repeat(32),
  CUSTOMER_REFRESH_SECRET: 'b'.repeat(32),
  ADMIN_JWT_SECRET: 'c'.repeat(32),
  ADMIN_REFRESH_SECRET: 'd'.repeat(32),
  REGISTRATION_JWT_SECRET: 'e'.repeat(32),
  OTP_HASH_SECRET: 'f'.repeat(32),
  ARQAM_API_KEY: 'key',
  TYPESENSE_API_KEY: 'search-key-123',
};

const productionStorage = {
  MAIL_DRIVER: 'smtp',
  MAIL_FROM: 'Store <no-reply@shop.test>',
  SMTP_HOST: 'smtp.shop.test',
  ADMIN_ALERT_EMAIL: 'ops@shop.test',
  STORAGE_DRIVER: 'r2',
  R2_ENDPOINT: 'https://r2.example.test',
  R2_ACCESS_KEY_ID: 'id',
  R2_SECRET_ACCESS_KEY: 'secret',
  R2_BUCKET: 'bucket',
  CLOUDFLARE_ZONE_ID: 'zone',
  CLOUDFLARE_API_TOKEN: 'token',
};

describe('parseEnv', () => {
  it('applies defaults and coerces types', () => {
    const env = parseEnv({ ...valid, PORT: '4000', CORS_ORIGINS: 'http://a.test, http://b.test' });
    expect(env.PORT).toBe(4000);
    expect(env.CORS_ORIGINS).toEqual(['http://a.test', 'http://b.test']);
    expect(env.MONGODB_REQUIRE_REPLICA_SET).toBe(true);
    expect(env.TRUST_PROXY).toBe(false);
  });

  it('parses booleans from strings without treating "false" as true', () => {
    expect(parseEnv({ ...valid, SWAGGER_ENABLED: 'false' }).SWAGGER_ENABLED).toBe(false);
    expect(parseEnv({ ...valid, TRUST_PROXY: '2' }).TRUST_PROXY).toBe(2);
  });

  it('fails fast listing every problem', () => {
    expect(() => parseEnv({ PORT: 'abc', MONGODB_URI: 'http://nope' })).toThrow(
      /PORT[\s\S]*BRAND_NAME_AR[\s\S]*MONGODB_URI[\s\S]*REDIS_URL/,
    );
  });

  it('rejects unsafe production settings', () => {
    expect(() =>
      parseEnv({ ...valid, NODE_ENV: 'production', CORS_ORIGINS: '*' }),
    ).toThrow(/wildcard origin/);
    expect(() =>
      parseEnv({ ...valid, NODE_ENV: 'production', LOG_PRETTY: 'true' }),
    ).toThrow(/LOG_PRETTY/);
  });

  it('refuses to start with the fixed OTP code enabled in production', () => {
    const production = { ...valid, ...productionStorage, NODE_ENV: 'production', CORS_ORIGINS: 'https://shop.test' };
    expect(() => parseEnv({ ...production, OTP_FIXED_CODE_ENABLED: 'true' })).toThrow(/OTP_FIXED_CODE_ENABLED/);
    expect(parseEnv({ ...production, OTP_FIXED_CODE_ENABLED: 'false' }).OTP_FIXED_CODE_ENABLED).toBe(false);
  });

  it('requires R2 and Cloudflare purge settings in production, and R2 credentials with the r2 driver', () => {
    const production = { ...valid, NODE_ENV: 'production', CORS_ORIGINS: 'https://shop.test' };
    expect(() => parseEnv(production)).toThrow(/STORAGE_DRIVER[\s\S]*CLOUDFLARE_ZONE_ID/);
    expect(() => parseEnv({ ...valid, STORAGE_DRIVER: 'r2' })).toThrow(/R2_BUCKET/);
    expect(parseEnv({ ...production, ...productionStorage }).STORAGE_DRIVER).toBe('r2');
  });

  it('requires SMTP and an alert address in production, and SMTP settings with the smtp driver', () => {
    const production = { ...valid, ...productionStorage, NODE_ENV: 'production', CORS_ORIGINS: 'https://shop.test' };
    expect(() => parseEnv({ ...production, MAIL_DRIVER: 'log' })).toThrow(/MAIL_DRIVER/);
    expect(() => parseEnv({ ...production, ADMIN_ALERT_EMAIL: undefined })).toThrow(/ADMIN_ALERT_EMAIL/);
    expect(() => parseEnv({ ...valid, MAIL_DRIVER: 'smtp' })).toThrow(/SMTP_HOST/);
  });

  it('requires a Typesense key and rejects a placeholder one in production', () => {
    const { TYPESENSE_API_KEY: _unused, ...withoutKey } = valid;
    expect(() => parseEnv(withoutKey)).toThrow(/TYPESENSE_API_KEY/);
    const production = { ...valid, ...productionStorage, NODE_ENV: 'production', CORS_ORIGINS: 'https://shop.test' };
    expect(() => parseEnv({ ...production, TYPESENSE_API_KEY: 'change-me-typesense' })).toThrow(/TYPESENSE_API_KEY/);
  });

  it('requires the ARQAM key unless the fixed code is enabled', () => {
    const { ARQAM_API_KEY: _unused, ...withoutKey } = valid;
    expect(() => parseEnv(withoutKey)).toThrow(/ARQAM_API_KEY/);
    expect(parseEnv({ ...withoutKey, OTP_FIXED_CODE_ENABLED: 'true' }).OTP_FIXED_CODE).toBe('123456');
  });

  it('rejects short, duplicated, or placeholder secrets', () => {
    expect(() => parseEnv({ ...valid, ADMIN_JWT_SECRET: 'short' })).toThrow(/ADMIN_JWT_SECRET/);
    expect(() => parseEnv({ ...valid, ADMIN_JWT_SECRET: valid.CUSTOMER_JWT_SECRET })).toThrow(/different value/);
    expect(() =>
      parseEnv({ ...valid, NODE_ENV: 'production', CORS_ORIGINS: 'https://s.test', OTP_HASH_SECRET: 'change-me-'.padEnd(40, 'x'), ...productionStorage }),
    ).toThrow(/placeholder/);
  });

  it('rejects a default page size above the maximum', () => {
    expect(() =>
      parseEnv({ ...valid, PAGINATION_DEFAULT_LIMIT: '50', PAGINATION_MAX_LIMIT: '10' }),
    ).toThrow(/PAGINATION_DEFAULT_LIMIT/);
  });

  describe('swagger, trusted proxy and revalidation settings', () => {
    const production = { ...valid, ...productionStorage, NODE_ENV: 'production', CORS_ORIGINS: 'https://shop.test' };
    const swagger = (raw: Record<string, unknown>) => new AppConfig({ get: (key: string) => parseEnv(raw)[key as keyof Env] } as never).swaggerEnabled;

    it('turns the API docs off in production unless SWAGGER_ENABLED is set', () => {
      expect(swagger({ ...valid, NODE_ENV: 'development' })).toBe(true);
      expect(swagger(production)).toBe(false);
      expect(swagger({ ...production, SWAGGER_ENABLED: 'true' })).toBe(true);
      expect(swagger({ ...valid, NODE_ENV: 'development', SWAGGER_ENABLED: 'false' })).toBe(false);
    });

    it('ignores proxy headers by default and validates the Cloudflare mode', () => {
      expect(parseEnv(valid).TRUSTED_PROXY_MODE).toBe('none');
      expect(() => parseEnv({ ...valid, TRUSTED_PROXY_MODE: 'cloudflare' })).toThrow(/TRUSTED_PROXY_CIDRS/);
      expect(() => parseEnv({ ...valid, TRUSTED_PROXY_MODE: 'cloudflare', TRUSTED_PROXY_CIDRS: '10.0.0.0/99' })).toThrow(/not an IP address or CIDR/);
      expect(parseEnv({ ...valid, TRUSTED_PROXY_MODE: 'cloudflare', TRUSTED_PROXY_CIDRS: '173.245.48.0/20, 2400:cb00::/32, 127.0.0.1' }).TRUSTED_PROXY_CIDRS).toHaveLength(3);
    });

    it('needs a secret for REVALIDATE_URL and https in production', () => {
      expect(parseEnv(valid).REVALIDATE_URL).toBeUndefined();
      expect(() => parseEnv({ ...valid, REVALIDATE_URL: 'https://store.test/api/revalidate' })).toThrow(/REVALIDATE_SECRET/);
      expect(() => parseEnv({ ...production, REVALIDATE_URL: 'http://store.test/api/revalidate', REVALIDATE_SECRET: 'x'.repeat(16) })).toThrow(/https/);
      expect(parseEnv({ ...production, REVALIDATE_URL: 'https://store.test/api/revalidate', REVALIDATE_SECRET: 'x'.repeat(16) }).REVALIDATE_URL).toBe('https://store.test/api/revalidate');
    });
  });
});

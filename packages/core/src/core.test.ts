import { describe, expect, it } from 'vitest';
import { commonAr, commonEn, createI18n, messageKeys, translate } from './i18n';
import { ApiError, NetworkError, isApiError, isErrorCode } from './errors';
import { DEFAULT_LOCALE, directionOf, isLocale } from './locale';
import { defaultBrand, localized } from './brand';
import { formatDate, formatMoney, formatNumber } from './format';
import { loadConfig } from './config';

describe('config', () => {
  const base = { APP_ENV: 'dev', API_BASE_URL: 'https://api.example.com', SITE_URL: 'https://store.example.com' };

  it('parses and applies defaults', () => {
    expect(loadConfig(base)).toEqual({
      appEnv: 'dev',
      apiBaseUrl: 'https://api.example.com',
      siteUrl: 'https://store.example.com',
      defaultLocale: 'ar',
      currency: 'JOD',
      currencyFractionDigits: 3,
      timeZone: 'Asia/Amman',
      requestTimeoutMs: 15000,
    });
  });

  it('allows mock without an API URL', () => {
    expect(loadConfig({ APP_ENV: 'mock', SITE_URL: 'http://localhost:3000' }).apiBaseUrl).toBeNull();
  });

  it('requires the API URL outside mock and names the bad variable', () => {
    expect(() => loadConfig({ APP_ENV: 'prod', SITE_URL: 'https://s.example.com' })).toThrow(/API_BASE_URL/);
    expect(() => loadConfig({ ...base, SITE_URL: 'nope' })).toThrow(/SITE_URL/);
    expect(() => loadConfig({ ...base, APP_ENV: 'staging' })).toThrow(/APP_ENV/);
  });
});

describe('locale and brand', () => {
  it('knows locales and directions', () => {
    expect([isLocale('ar'), isLocale('fr'), isLocale(1), DEFAULT_LOCALE]).toEqual([true, false, false, 'ar']);
    expect([directionOf('ar'), directionOf('en')]).toEqual(['rtl', 'ltr']);
  });

  it('picks brand text by locale', () => {
    expect(localized(defaultBrand.name, 'en')).toBe('Pet Store');
  });
});

describe('errors', () => {
  it('exposes code, field errors and type guards', () => {
    const error = new ApiError('VALIDATION_FAILED', 'Bad', 422, [{ field: 'a', message: 'x' }, { field: 'a', message: 'y' }, { rule: 'r' }, { field: 'b' }], 'r1');
    expect(error.fieldErrors()).toEqual({ a: 'x' });
    expect([isApiError(error), isApiError(new Error('x')), isErrorCode(error, 'VALIDATION_FAILED'), isErrorCode(error, 'X'), isErrorCode('x', 'X')]).toEqual([true, false, true, false, false]);
    expect(new ApiError('X', 'm', 500).details).toEqual([]);
    expect(new NetworkError().message).toBe('Network request failed');
    expect(new NetworkError('custom').message).toBe('custom');
  });
});

describe('formatting', () => {
  const money = { currency: 'JOD', fractionDigits: 3 };

  it('formats fils as JOD with 3 decimals in both languages', () => {
    expect(formatMoney(12500, 'en', money)).toMatch(/12\.500/);
    expect(formatMoney(12500, 'ar', money)).toMatch(/12\.500/);
  });

  it('formats dates in the configured time zone', () => {
    expect(formatDate('2026-01-01T21:30:00.000Z', 'en', 'Asia/Amman')).toMatch(/Jan 2, 2026/);
    expect(formatDate('2026-01-01T21:30:00.000Z', 'en', 'Asia/Amman', true)).toMatch(/12:30/);
    expect(formatNumber(1234, 'en')).toBe('1,234');
  });
});

describe('i18n', () => {
  const sample = createI18n({
    en: { nav: { home: 'Home' }, product: { from: 'From {price}' } },
    ar: { nav: { home: 'الرئيسية' }, product: { from: 'ابتداءً من {price}' } },
  });

  it('has the same common keys in Arabic and English', () => {
    expect(messageKeys(commonAr).sort()).toEqual(messageKeys(commonEn).sort());
  });

  it('lists nested keys', () => {
    expect(messageKeys({ a: { b: 'x' }, c: 'y' })).toEqual(['a.b', 'c']);
  });

  it('translates, fills params and falls back to the key', () => {
    expect(translate('en', 'common.retry')).toBe('Try again');
    expect(sample.translate('en', 'product.from', { price: '1' })).toBe('From 1');
    expect(sample.translate('en', 'product.from')).toBe('From {price}');
    expect(sample.translate('ar', 'nav.home')).toBe('الرئيسية');
    expect(sample.translate('en', 'nav' as never)).toBe('nav');
    expect(sample.translate('en', 'x.y' as never)).toBe('x.y');
  });
});

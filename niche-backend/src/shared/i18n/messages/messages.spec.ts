import { ERROR_CODES } from '../../domain/error-codes.js';
import { ERROR_HTTP_STATUS } from '../../presentation/http/error-http-status.js';
import { ar } from './ar.js';
import { en } from './en.js';

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('message catalogs', () => {
  it('define exactly the same keys in both languages', () => {
    expect(Object.keys(ar).sort()).toEqual(Object.keys(en).sort());
  });

  it('use the same placeholders in both languages', () => {
    for (const key of Object.keys(en) as (keyof typeof en)[]) {
      expect(placeholders(ar[key]), key).toEqual(placeholders(en[key]));
    }
  });

  it('have no empty text', () => {
    for (const text of [...Object.values(en), ...Object.values(ar)]) {
      expect(text.trim()).not.toBe('');
    }
  });

  it('cover every error code with a message and an HTTP status', () => {
    for (const code of ERROR_CODES) {
      expect(en[`error.${code}`], code).toBeTruthy();
      expect(ar[`error.${code}`], code).toBeTruthy();
      expect(ERROR_HTTP_STATUS[code], code).toBeGreaterThanOrEqual(400);
    }
  });
});

import { resolveLanguage } from './language.js';

describe('resolveLanguage', () => {
  it('falls back when the header is missing or unsupported', () => {
    expect(resolveLanguage(undefined, 'ar')).toBe('ar');
    expect(resolveLanguage('fr-FR,de;q=0.8', 'en')).toBe('en');
  });

  it('honours quality values and regional tags', () => {
    expect(resolveLanguage('en-US;q=0.5, ar;q=0.9', 'en')).toBe('ar');
    expect(resolveLanguage('AR-JO', 'en')).toBe('ar');
  });

  it('skips q=0 entries', () => {
    expect(resolveLanguage('ar;q=0, en', 'ar')).toBe('en');
  });
});

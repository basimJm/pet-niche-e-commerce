import { describe, expect, it } from 'vitest';
import { slugify } from './slug.js';

describe('slugify', () => {
  it('creates lowercase ASCII slugs', () => {
    expect(slugify("  Men's Leather Wallet! ")).toBe('men-s-leather-wallet');
    expect(slugify('Café Crème')).toBe('cafe-creme');
  });
  it('returns an empty string when nothing usable remains', () => {
    expect(slugify('محفظة')).toBe('');
  });
});

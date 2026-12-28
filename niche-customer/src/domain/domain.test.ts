import { describe, expect, it } from 'vitest';
import { safeInternalPath } from './links';
import { imageUrl } from './media';

describe('safeInternalPath', () => {
  it('keeps same-site paths', () => {
    expect(safeInternalPath('/products?x=1', '/f')).toBe('/products?x=1');
  });

  it.each([null, undefined, '', 'https://evil.com', '//evil.com', '/\\evil.com', 'javascript:alert(1)', '/a\nb'])('rejects %j', (link) => {
    expect(safeInternalPath(link, '/f')).toBe('/f');
  });
});

describe('imageUrl', () => {
  const image = { id: '1', kind: 'image' as const, width: 1, height: 1, urls: { thumb: 't', large: 'l' } };

  it('picks the requested size, then any size', () => {
    expect(imageUrl(image, 'large')).toBe('l');
    expect(imageUrl(image)).toBe('t');
    expect(imageUrl({ ...image, urls: { other: 'o' } })).toBe('o');
  });

  it('returns null for missing, video or empty media', () => {
    expect(imageUrl(null)).toBeNull();
    expect(imageUrl(undefined)).toBeNull();
    expect(imageUrl({ id: 'v', kind: 'video', url: 'u' })).toBeNull();
    expect(imageUrl({ ...image, urls: {} })).toBeNull();
  });
});

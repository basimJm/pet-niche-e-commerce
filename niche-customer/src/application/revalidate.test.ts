import { describe, expect, it } from 'vitest';
import { authorizeRevalidation } from './revalidate';

describe('authorizeRevalidation', () => {
  it('stays closed when no secret is configured', () => {
    expect(authorizeRevalidation(undefined, 'x')).toBe('unconfigured');
    expect(authorizeRevalidation('', '')).toBe('unconfigured');
  });

  it('allows only the exact secret', () => {
    expect(authorizeRevalidation('s3cret', 's3cret')).toBe('allowed');
    expect(authorizeRevalidation('s3cret', 's3cre')).toBe('forbidden');
    expect(authorizeRevalidation('s3cret', 's3cretx')).toBe('forbidden');
    expect(authorizeRevalidation('s3cret', 'S3cret')).toBe('forbidden');
    expect(authorizeRevalidation('s3cret', null)).toBe('forbidden');
  });
});

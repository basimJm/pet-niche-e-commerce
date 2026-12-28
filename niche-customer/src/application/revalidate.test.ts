import { describe, expect, it, vi } from 'vitest';
import { authorizeRevalidation, revalidationResponse } from './revalidate';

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

describe('revalidationResponse', () => {
  it('answers 200 and expires the tag only with the secret', () => {
    const expire = vi.fn();
    expect(revalidationResponse('s', 's', 'catalog', expire)).toEqual({ status: 200, body: { revalidated: true, tag: 'catalog' } });
    expect(expire).toHaveBeenCalledWith('catalog');
  });

  it('answers 403 for a wrong or missing secret and 503 when unconfigured, expiring nothing', () => {
    const expire = vi.fn();
    expect(revalidationResponse('s', 'x', 'catalog', expire)).toEqual({ status: 403, body: { revalidated: false } });
    expect(revalidationResponse('s', null, 'catalog', expire).status).toBe(403);
    expect(revalidationResponse(undefined, 's', 'catalog', expire).status).toBe(503);
    expect(expire).not.toHaveBeenCalled();
  });
});

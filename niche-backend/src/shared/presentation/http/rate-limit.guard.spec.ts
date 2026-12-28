import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AppError } from '../../domain/app-error.js';
import type { RateLimiter } from '../../application/rate-limiter.js';
import { RateLimitGuard } from './rate-limit.guard.js';

function context(handlerMeta: Record<string, unknown> = {}) {
  const headers: Record<string, unknown> = {};
  const handler = () => undefined;
  const klass = class {};
  const reflector = {
    getAllAndOverride: (key: string) => handlerMeta[key],
  } as unknown as Reflector;
  const ctx = {
    getHandler: () => handler,
    getClass: () => klass,
    switchToHttp: () => ({
      getRequest: () => ({ ip: '1.2.3.4' }),
      getResponse: () => ({ setHeader: (k: string, v: unknown) => (headers[k] = v) }),
    }),
  } as unknown as ExecutionContext;
  return { ctx, headers, reflector };
}

const config = {
  get: (key: string) => ({ RATE_LIMIT_FAIL_OPEN: true, RATE_LIMIT_DEFAULT_LIMIT: 5, RATE_LIMIT_DEFAULT_TTL_SECONDS: 60, RATE_LIMIT_OTP_LIMIT: 2, RATE_LIMIT_OTP_TTL_SECONDS: 30 })[key],
} as never;

describe('RateLimitGuard', () => {
  it('uses the profile limits from config and exposes headers', async () => {
    const consume = vi.fn().mockResolvedValue({ allowed: true, limit: 2, remaining: 1, retryAfterSeconds: 30 });
    const { ctx, headers, reflector } = context({ rateLimitProfile: 'OTP' });
    const guard = new RateLimitGuard(reflector, config, { consume } as RateLimiter);

    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(consume).toHaveBeenCalledWith('OTP:1.2.3.4', 2, 30);
    expect(headers['RateLimit-Remaining']).toBe(1);
  });

  it('throws RATE_LIMITED with retry seconds when over the limit', async () => {
    const consume = vi.fn().mockResolvedValue({ allowed: false, limit: 5, remaining: 0, retryAfterSeconds: 42 });
    const { ctx, reflector } = context();
    const guard = new RateLimitGuard(reflector, config, { consume } as RateLimiter);

    const error = await guard.canActivate(ctx).catch((e) => e);
    expect(error).toBeInstanceOf(AppError);
    expect(error).toMatchObject({ code: 'RATE_LIMITED', retryAfterSeconds: 42 });
  });

  it('skips counting when the route opts out', async () => {
    const consume = vi.fn();
    const { ctx, reflector } = context({ skipRateLimit: true });
    const guard = new RateLimitGuard(reflector, config, { consume } as RateLimiter);
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(consume).not.toHaveBeenCalled();
  });

  it('fails open when the limiter is down and fail-open is enabled', async () => {
    const consume = vi.fn().mockRejectedValue(new Error('redis down'));
    const { ctx, reflector } = context();
    const guard = new RateLimitGuard(reflector, config, { consume } as RateLimiter);
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
  });

  it.each(['AUTH', 'OTP', 'ORDER'])('fails closed with SERVICE_UNAVAILABLE for the %s profile even when fail-open is enabled', async (profile) => {
    const consume = vi.fn().mockRejectedValue(new Error('redis down'));
    const { ctx, reflector } = context({ rateLimitProfile: profile });
    const guard = new RateLimitGuard(reflector, config, { consume } as RateLimiter);
    await expect(guard.canActivate(ctx)).rejects.toMatchObject({ code: 'SERVICE_UNAVAILABLE' });
  });

  it('fails closed for any profile when fail-open is disabled', async () => {
    const consume = vi.fn().mockRejectedValue(new Error('redis down'));
    const { ctx, reflector } = context({ rateLimitProfile: 'SEARCH' });
    const strict = { get: () => false } as never;
    const guard = new RateLimitGuard(reflector, strict, { consume } as RateLimiter);
    await expect(guard.canActivate(ctx)).rejects.toMatchObject({ code: 'SERVICE_UNAVAILABLE' });
  });
});

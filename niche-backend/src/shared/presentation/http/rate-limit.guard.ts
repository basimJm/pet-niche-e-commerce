import {
  Inject,
  Injectable,
  Logger,
  SetMetadata,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import { AppConfig } from '../../config/app-config.module.js';
import type { RateLimitProfile } from '../../config/env.schema.js';
import { AppError } from '../../domain/app-error.js';
import { RATE_LIMITER, type RateLimiter } from '../../application/rate-limiter.js';

const PROFILE_KEY = 'rateLimitProfile';
const SKIP_KEY = 'skipRateLimit';
/** Login, OTP and order routes protect money and SMS cost: they refuse to serve when the limiter is down. */
const FAIL_CLOSED_PROFILES: RateLimitProfile[] = ['AUTH', 'OTP', 'ORDER'];

/** Applies a stricter named profile (limits come from env) to a route or controller. */
export const RateLimit = (profile: RateLimitProfile) => SetMetadata(PROFILE_KEY, profile);
export const SkipRateLimit = () => SetMetadata(SKIP_KEY, true);

@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly logger = new Logger(RateLimitGuard.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly config: AppConfig,
    @Inject(RATE_LIMITER) private readonly limiter: RateLimiter,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(SKIP_KEY, targets)) return true;
    const profile =
      this.reflector.getAllAndOverride<RateLimitProfile>(PROFILE_KEY, targets) ??
      'DEFAULT';

    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();

    let decision;
    try {
      decision = await this.limiter.consume(
        `${profile}:${req.ip ?? 'unknown'}`,
        this.config.get(`RATE_LIMIT_${profile}_LIMIT`),
        this.config.get(`RATE_LIMIT_${profile}_TTL_SECONDS`),
      );
    } catch (error) {
      if (!FAIL_CLOSED_PROFILES.includes(profile) && this.config.get('RATE_LIMIT_FAIL_OPEN')) {
        this.logger.warn(`Rate limiter unavailable: ${(error as Error).message}`);
        return true;
      }
      throw new AppError('SERVICE_UNAVAILABLE', { cause: error });
    }

    res.setHeader('RateLimit-Limit', decision.limit);
    res.setHeader('RateLimit-Remaining', decision.remaining);
    res.setHeader('RateLimit-Reset', decision.retryAfterSeconds);
    if (!decision.allowed) {
      throw new AppError('RATE_LIMITED', {
        retryAfterSeconds: decision.retryAfterSeconds,
      });
    }
    return true;
  }
}

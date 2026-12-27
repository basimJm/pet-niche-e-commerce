import { Injectable } from '@nestjs/common';
import type { CookieOptions, Request, Response } from 'express';
import type { Audience, ClientContext, SessionTokens } from '../sessions/domain/audience.js';
import { API_PREFIX } from '../shared/api-prefix.js';
import { AppConfig } from '../shared/config/app-config.module.js';

const COOKIE_NAMES: Record<Audience, string> = { customer: 'customer_rt', admin: 'admin_rt' };

/** Reads and writes the httpOnly refresh-token cookie, scoped to the audience's auth routes. */
@Injectable()
export class AuthCookies {
  constructor(private readonly config: AppConfig) {}

  private options(audience: Audience): CookieOptions {
    return {
      httpOnly: true,
      secure: this.config.cookieSecure,
      sameSite: this.config.get('COOKIE_SAME_SITE'),
      domain: this.config.get('COOKIE_DOMAIN'),
      path: `/${API_PREFIX}/${audience}/auth`,
    };
  }

  read(audience: Audience, request: Request): string | undefined {
    const value = (request.cookies as Record<string, unknown> | undefined)?.[COOKIE_NAMES[audience]];
    return typeof value === 'string' && value.length > 0 ? value : undefined;
  }

  set(audience: Audience, response: Response, tokens: SessionTokens): void {
    response.cookie(COOKIE_NAMES[audience], tokens.refreshToken, {
      ...this.options(audience),
      expires: tokens.refreshExpiresAt,
    });
  }

  clear(audience: Audience, response: Response): void {
    response.clearCookie(COOKIE_NAMES[audience], this.options(audience));
  }

  context(request: Request): ClientContext {
    return { ip: request.ip, userAgent: request.headers['user-agent'] };
  }
}

/** Token fields that go in a response body; the refresh token never does. */
export const publicTokens = (tokens: SessionTokens) => ({
  accessToken: tokens.accessToken,
  tokenType: 'Bearer' as const,
  expiresIn: tokens.expiresIn,
});

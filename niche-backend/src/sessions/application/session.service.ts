import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { AppConfig } from '../../shared/config/app-config.module.js';
import { AppError } from '../../shared/domain/app-error.js';
import type { Audience, ClientContext, SessionTokens } from '../domain/audience.js';
import { RefreshTokenRepository } from './refresh-token.repository.js';

@Injectable()
export class SessionService {
  private readonly jwt = new JwtService();

  constructor(
    private readonly config: AppConfig,
    private readonly tokens: RefreshTokenRepository,
  ) {}

  private accessSecret(audience: Audience) {
    return this.config.get(audience === 'customer' ? 'CUSTOMER_JWT_SECRET' : 'ADMIN_JWT_SECRET');
  }

  private refreshSecret(audience: Audience) {
    return this.config.get(
      audience === 'customer' ? 'CUSTOMER_REFRESH_SECRET' : 'ADMIN_REFRESH_SECRET',
    );
  }

  private accessTtl(audience: Audience) {
    return this.config.get(
      audience === 'customer' ? 'CUSTOMER_ACCESS_TTL_SECONDS' : 'ADMIN_ACCESS_TTL_SECONDS',
    );
  }

  private refreshTtl(audience: Audience) {
    return this.config.get(
      audience === 'customer' ? 'CUSTOMER_REFRESH_TTL_SECONDS' : 'ADMIN_REFRESH_TTL_SECONDS',
    );
  }

  private hash(audience: Audience, raw: string) {
    return createHmac('sha256', this.refreshSecret(audience)).update(raw).digest('hex');
  }

  /** Verifies an access token and returns the subject id, or undefined when invalid/expired. */
  async verifyAccess(audience: Audience, token: string): Promise<string | undefined> {
    try {
      const payload = await this.jwt.verifyAsync<{ sub?: string; aud?: string }>(token, {
        secret: this.accessSecret(audience),
        algorithms: ['HS256'],
        audience,
      });
      return payload.sub;
    } catch {
      return undefined;
    }
  }

  private async signAccess(audience: Audience, subjectId: string) {
    const expiresIn = this.accessTtl(audience);
    const accessToken = await this.jwt.signAsync(
      {},
      {
        secret: this.accessSecret(audience),
        algorithm: 'HS256',
        audience,
        subject: subjectId,
        expiresIn,
        jwtid: randomUUID(),
      },
    );
    return { accessToken, expiresIn };
  }

  private async issueRefresh(
    audience: Audience,
    subjectId: string,
    family: string,
    context: ClientContext,
  ) {
    const raw = randomBytes(32).toString('base64url');
    const refreshExpiresAt = new Date(Date.now() + this.refreshTtl(audience) * 1000);
    await this.tokens.insert({
      audience,
      subjectId,
      family,
      tokenHash: this.hash(audience, raw),
      expiresAt: refreshExpiresAt,
      ip: context.ip,
      userAgent: context.userAgent?.slice(0, 300),
    });
    return { refreshToken: raw, refreshExpiresAt };
  }

  /** Starts a new session (new token family). */
  async issue(
    audience: Audience,
    subjectId: string,
    context: ClientContext,
  ): Promise<SessionTokens> {
    const [access, refresh] = await Promise.all([
      this.signAccess(audience, subjectId),
      this.issueRefresh(audience, subjectId, randomUUID(), context),
    ]);
    return { ...access, ...refresh };
  }

  /**
   * Rotates a refresh token. Each token works once; a second use inside the grace window
   * (concurrent requests from the same client) gets a sibling token, while a later reuse is
   * treated as theft and revokes the whole family.
   * `isSubjectActive` lets the caller veto the session (e.g. blocked customer).
   */
  async refresh(
    audience: Audience,
    rawToken: string | undefined,
    context: ClientContext,
    isSubjectActive: (subjectId: string) => Promise<boolean>,
  ): Promise<{ subjectId: string; tokens: SessionTokens }> {
    const invalid = () => new AppError('INVALID_REFRESH_TOKEN');
    if (!rawToken) throw invalid();

    const now = new Date();
    const tokenHash = this.hash(audience, rawToken);
    let record = await this.tokens.consume(tokenHash, now);

    if (!record) {
      const existing = await this.tokens.findByHash(tokenHash);
      if (!existing || existing.audience !== audience) throw invalid();
      if (existing.revokedAt || existing.expiresAt <= now) throw invalid();
      const withinGrace =
        existing.usedAt !== undefined &&
        now.getTime() - existing.usedAt.getTime() <= this.config.get('REFRESH_GRACE_SECONDS') * 1000;
      if (!withinGrace) {
        await this.tokens.revokeFamily(existing.family, now);
        throw invalid();
      }
      record = existing;
    }

    if (!(await isSubjectActive(record.subjectId))) {
      await this.tokens.revokeAllForSubject(audience, record.subjectId, now);
      throw invalid();
    }

    const [access, refresh] = await Promise.all([
      this.signAccess(audience, record.subjectId),
      this.issueRefresh(audience, record.subjectId, record.family, context),
    ]);
    return { subjectId: record.subjectId, tokens: { ...access, ...refresh } };
  }

  /** Ends one session (the family of the presented token). Silent when the token is unknown. */
  async revokeSession(audience: Audience, rawToken: string | undefined): Promise<void> {
    if (!rawToken) return;
    const existing = await this.tokens.findByHash(this.hash(audience, rawToken));
    if (existing && existing.audience === audience) {
      await this.tokens.revokeFamily(existing.family, new Date());
    }
  }

  revokeAll(audience: Audience, subjectId: string): Promise<void> {
    return this.tokens.revokeAllForSubject(audience, subjectId, new Date());
  }
}

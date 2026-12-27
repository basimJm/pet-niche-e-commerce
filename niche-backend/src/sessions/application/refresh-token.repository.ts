import type { Audience, RefreshTokenRecord } from '../domain/audience.js';

/** Port for stored (hashed) refresh tokens. */
export abstract class RefreshTokenRepository {
  abstract insert(data: {
    audience: Audience;
    subjectId: string;
    family: string;
    tokenHash: string;
    expiresAt: Date;
    ip?: string;
    userAgent?: string;
  }): Promise<void>;

  abstract findByHash(tokenHash: string): Promise<RefreshTokenRecord | null>;

  /**
   * Atomically marks a live (unused, unrevoked, unexpired) token as used.
   * Returns it only for the single caller that won the race.
   */
  abstract consume(tokenHash: string, now: Date): Promise<RefreshTokenRecord | null>;

  abstract revokeFamily(family: string, now: Date): Promise<void>;
  abstract revokeAllForSubject(audience: Audience, subjectId: string, now: Date): Promise<void>;
}

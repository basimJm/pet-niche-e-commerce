export type Audience = 'customer' | 'admin';

export interface RefreshTokenRecord {
  id: string;
  audience: Audience;
  subjectId: string;
  family: string;
  tokenHash: string;
  expiresAt: Date;
  usedAt?: Date;
  revokedAt?: Date;
}

export interface ClientContext {
  ip?: string;
  userAgent?: string;
}

export interface SessionTokens {
  accessToken: string;
  /** Seconds until the access token expires. */
  expiresIn: number;
  /** Raw refresh token: goes only into the httpOnly cookie, never into a response body. */
  refreshToken: string;
  refreshExpiresAt: Date;
}

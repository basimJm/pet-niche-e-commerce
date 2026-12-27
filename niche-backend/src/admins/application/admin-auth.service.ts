import { Injectable } from '@nestjs/common';
import * as argon2 from 'argon2';
import { SessionService } from '../../sessions/application/session.service.js';
import type { ClientContext, SessionTokens } from '../../sessions/domain/audience.js';
import { AppConfig } from '../../shared/config/app-config.module.js';
import { AppError } from '../../shared/domain/app-error.js';
import type { Admin } from '../domain/admin.js';
import { AdminRepository, LoginAttemptStore } from './admin.repository.js';

// Verified when the email is unknown, so response time does not reveal which emails exist.
let dummyHash: Promise<string> | undefined;

/** IPs are throttled more loosely than emails because offices share one address. */
const IP_ATTEMPT_MULTIPLIER = 4;

export const toAdminProfile = (admin: Admin) => ({
  id: admin.id,
  email: admin.email,
  name: admin.name,
  role: admin.role,
});

@Injectable()
export class AdminAuthService {
  constructor(
    private readonly config: AppConfig,
    private readonly admins: AdminRepository,
    private readonly attempts: LoginAttemptStore,
    private readonly sessions: SessionService,
  ) {}

  async login(
    email: string,
    password: string,
    context: ClientContext,
  ): Promise<{ admin: Admin; tokens: SessionTokens }> {
    const normalized = email.trim().toLowerCase();
    const max = this.config.get('ADMIN_LOGIN_MAX_ATTEMPTS');
    const window = this.config.get('ADMIN_LOGIN_LOCK_SECONDS');
    const emailKey = `email:${normalized}`;
    const ipKey = context.ip ? `ip:${context.ip}` : undefined;

    const locked =
      (await this.attempts.failures(emailKey)) >= max ||
      (ipKey !== undefined && (await this.attempts.failures(ipKey)) >= max * IP_ATTEMPT_MULTIPLIER);
    if (locked) {
      const seconds = Math.max(1, await this.attempts.ttl(emailKey), ipKey ? await this.attempts.ttl(ipKey) : 0);
      throw new AppError('TOO_MANY_LOGIN_ATTEMPTS', { params: { seconds }, retryAfterSeconds: seconds });
    }

    const admin = await this.admins.findByEmail(normalized);
    dummyHash ??= argon2.hash('not-a-real-password');
    const valid = await argon2.verify(admin?.passwordHash ?? (await dummyHash), password).catch(() => false);

    if (!admin || !valid || admin.status !== 'active') {
      await this.attempts.recordFailure(emailKey, window);
      if (ipKey) await this.attempts.recordFailure(ipKey, window);
      throw new AppError('INVALID_CREDENTIALS');
    }

    await this.attempts.reset(emailKey);
    await this.admins.recordLogin(admin.id, new Date());
    return { admin, tokens: await this.sessions.issue('admin', admin.id, context) };
  }

  async refresh(rawToken: string | undefined, context: ClientContext) {
    return this.sessions.refresh('admin', rawToken, context, async (id) => {
      const admin = await this.admins.findById(id);
      return admin?.status === 'active';
    });
  }

  logout(rawToken: string | undefined) {
    return this.sessions.revokeSession('admin', rawToken);
  }

  async findActive(id: string): Promise<Admin | null> {
    const admin = await this.admins.findById(id);
    return admin?.status === 'active' ? admin : null;
  }

  /** Used by the seed script; idempotent on email. */
  async ensureAdmin(email: string, password: string, name: string): Promise<{ created: boolean }> {
    if (await this.admins.findByEmail(email)) return { created: false };
    await this.admins.create({
      email: email.toLowerCase(),
      name,
      passwordHash: await argon2.hash(password),
    });
    return { created: true };
  }
}

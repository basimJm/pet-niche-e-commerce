import { describe, expect, it } from 'vitest';
import { AppError } from '../../shared/domain/app-error.js';
import { fakeConfig } from '../../test-support/fake-config.js';
import type { Audience, RefreshTokenRecord } from '../domain/audience.js';
import { RefreshTokenRepository } from './refresh-token.repository.js';
import { SessionService } from './session.service.js';

class MemoryTokens extends RefreshTokenRepository {
  rows: RefreshTokenRecord[] = [];
  async insert(d: Parameters<RefreshTokenRepository['insert']>[0]) {
    this.rows.push({ id: String(this.rows.length), ...d });
  }
  async findByHash(h: string) { return this.rows.find((r) => r.tokenHash === h) ?? null; }
  async consume(h: string, now: Date) {
    const row = this.rows.find((r) => r.tokenHash === h);
    if (!row || row.usedAt || row.revokedAt || row.expiresAt <= now) return null;
    row.usedAt = now;
    return row;
  }
  async revokeFamily(f: string, now: Date) { this.rows.filter((r) => r.family === f).forEach((r) => (r.revokedAt ??= now)); }
  async revokeAllForSubject(a: Audience, s: string, now: Date) {
    this.rows.filter((r) => r.audience === a && r.subjectId === s).forEach((r) => (r.revokedAt ??= now));
  }
}

const active = async () => true;
const code = async (p: Promise<unknown>) => ((await p.catch((e: AppError) => e)) as AppError).code;

function setup(overrides: Record<string, string> = {}) {
  const tokens = new MemoryTokens();
  return { tokens, service: new SessionService(fakeConfig(overrides), tokens) };
}

describe('SessionService', () => {
  it('stores refresh tokens hashed, never raw', async () => {
    const { service, tokens } = setup();
    const session = await service.issue('customer', 'c1', {});
    expect(tokens.rows[0]!.tokenHash).not.toBe(session.refreshToken);
    expect(tokens.rows.some((r) => r.tokenHash === session.refreshToken)).toBe(false);
  });

  it('rotates: the old token stops working after the grace window', async () => {
    const { service } = setup({ REFRESH_GRACE_SECONDS: '1' });
    const first = await service.issue('customer', 'c1', {});
    const second = await service.refresh('customer', first.refreshToken, {}, active);
    expect(second.tokens.refreshToken).not.toBe(first.refreshToken);
    await new Promise((r) => setTimeout(r, 1100));
    expect(await code(service.refresh('customer', first.refreshToken, {}, active))).toBe('INVALID_REFRESH_TOKEN');
  });

  it('reuse after the grace window revokes the whole family', async () => {
    const { service, tokens } = setup({ REFRESH_GRACE_SECONDS: '1' });
    const first = await service.issue('customer', 'c1', {});
    const second = await service.refresh('customer', first.refreshToken, {}, active);
    await new Promise((r) => setTimeout(r, 1100));
    await code(service.refresh('customer', first.refreshToken, {}, active));
    expect(tokens.rows.every((r) => r.revokedAt)).toBe(true);
    expect(await code(service.refresh('customer', second.tokens.refreshToken, {}, active))).toBe('INVALID_REFRESH_TOKEN');
  });

  it('tolerates concurrent refreshes with the same token inside the grace window', async () => {
    const { service } = setup({ REFRESH_GRACE_SECONDS: '10' });
    const first = await service.issue('customer', 'c1', {});
    const results = await Promise.all([
      service.refresh('customer', first.refreshToken, {}, active),
      service.refresh('customer', first.refreshToken, {}, active),
    ]);
    expect(results[0]!.tokens.refreshToken).not.toBe(results[1]!.tokens.refreshToken);
    expect(await service.verifyAccess('customer', results[1]!.tokens.accessToken)).toBe('c1');
  });

  it('rejects an unknown, missing, or other-audience token', async () => {
    const { service } = setup();
    const admin = await service.issue('admin', 'a1', {});
    expect(await code(service.refresh('customer', 'nope', {}, active))).toBe('INVALID_REFRESH_TOKEN');
    expect(await code(service.refresh('customer', undefined, {}, active))).toBe('INVALID_REFRESH_TOKEN');
    expect(await code(service.refresh('customer', admin.refreshToken, {}, active))).toBe('INVALID_REFRESH_TOKEN');
  });

  it('revokes every session when the subject is no longer active', async () => {
    const { service, tokens } = setup();
    const a = await service.issue('customer', 'c1', {});
    await service.issue('customer', 'c1', {});
    expect(await code(service.refresh('customer', a.refreshToken, {}, async () => false))).toBe('INVALID_REFRESH_TOKEN');
    expect(tokens.rows.every((r) => r.revokedAt)).toBe(true);
  });

  it('revokeAll ends all sessions of one subject only', async () => {
    const { service } = setup();
    const mine = await service.issue('customer', 'c1', {});
    const other = await service.issue('customer', 'c2', {});
    await service.revokeAll('customer', 'c1');
    expect(await code(service.refresh('customer', mine.refreshToken, {}, active))).toBe('INVALID_REFRESH_TOKEN');
    await expect(service.refresh('customer', other.refreshToken, {}, active)).resolves.toBeDefined();
  });

  it('access tokens are bound to their audience', async () => {
    const { service } = setup();
    const customer = await service.issue('customer', 'c1', {});
    expect(await service.verifyAccess('customer', customer.accessToken)).toBe('c1');
    expect(await service.verifyAccess('admin', customer.accessToken)).toBeUndefined();
    expect(await service.verifyAccess('customer', 'garbage')).toBeUndefined();
  });
});

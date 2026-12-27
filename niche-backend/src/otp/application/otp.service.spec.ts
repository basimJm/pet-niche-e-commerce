import { describe, expect, it, vi } from 'vitest';
import { AppError } from '../../shared/domain/app-error.js';
import { fakeConfig } from '../../test-support/fake-config.js';
import { OtpSender } from './otp-sender.js';
import { OtpStore } from './otp-store.js';
import { OtpService } from './otp.service.js';

class MemoryStore extends OtpStore {
  data = new Map<string, { value: string; expiresAt: number }>();
  now = 0;
  private live(key: string) {
    const entry = this.data.get(key);
    if (entry && entry.expiresAt <= this.now) this.data.delete(key);
    return this.data.get(key);
  }
  async get(key: string) { return this.live(key)?.value ?? null; }
  async set(key: string, value: string, ttl: number) { this.data.set(key, { value, expiresAt: this.now + ttl * 1000 }); }
  async setIfAbsent(key: string, value: string, ttl: number) {
    if (this.live(key)) return false;
    await this.set(key, value, ttl);
    return true;
  }
  async incr(key: string, ttl: number) {
    const entry = this.live(key);
    const next = Number(entry?.value ?? 0) + 1;
    this.data.set(key, { value: String(next), expiresAt: entry?.expiresAt ?? this.now + ttl * 1000 });
    return next;
  }
  async decr(key: string) {
    const entry = this.live(key);
    if (entry) entry.value = String(Number(entry.value) - 1);
  }
  async del(key: string) { return this.live(key) !== undefined && this.data.delete(key); }
  async ttl(key: string) {
    const entry = this.live(key);
    return entry ? Math.ceil((entry.expiresAt - this.now) / 1000) : 0;
  }
}

function setup(overrides: Record<string, string> = {}) {
  const store = new MemoryStore();
  const sent: string[] = [];
  const send = vi.fn(async (_phone: string, code: string) => { sent.push(code); });
  const sender = { send } as unknown as OtpSender;
  const service = new OtpService(fakeConfig(overrides), store, sender);
  return { store, send, sent, service };
}

const PHONE = '+962791234567';
const code = async (e: Promise<unknown>) => (await e.catch((x: AppError) => x) as AppError).code;

describe('OtpService', () => {
  it('sends a random 6-digit code and verifies it once', async () => {
    const { service, sent } = setup();
    await service.request(PHONE, { ip: '1.1.1.1' });
    expect(sent[0]).toMatch(/^\d{6}$/);
    await expect(service.verify(PHONE, sent[0]!)).resolves.toBeUndefined();
    expect(await code(service.verify(PHONE, sent[0]!))).toBe('OTP_EXPIRED');
  });

  it('uses the fixed code when enabled', async () => {
    const { service, sent } = setup({ OTP_FIXED_CODE_ENABLED: 'true', OTP_FIXED_CODE: '654321' });
    await service.request(PHONE, {});
    expect(sent[0]).toBe('654321');
  });

  it('stores only a hash of the code', async () => {
    const { service, store, sent } = setup();
    await service.request(PHONE, {});
    const stored = await store.get(`otp:code:${PHONE}`);
    expect(stored).not.toContain(sent[0]!);
  });

  it('rejects a resend before 60 seconds and allows it afterwards', async () => {
    const { service, store } = setup();
    await service.request(PHONE, {});
    store.now += 30_000;
    expect(await code(service.request(PHONE, {}))).toBe('OTP_RESEND_TOO_SOON');
    store.now += 31_000;
    await expect(service.request(PHONE, {})).resolves.toBeDefined();
  });

  it('expires the code after 5 minutes', async () => {
    const { service, store, sent } = setup();
    await service.request(PHONE, {});
    store.now += 301_000;
    expect(await code(service.verify(PHONE, sent[0]!))).toBe('OTP_EXPIRED');
  });

  it('blocks for 15 minutes after 5 wrong attempts, even with the right code', async () => {
    const { service, store, sent } = setup();
    await service.request(PHONE, {});
    const wrong = sent[0] === '000000' ? '000001' : '000000';
    const errors: AppError[] = [];
    for (let i = 0; i < 5; i++) errors.push((await service.verify(PHONE, wrong).catch((e: AppError) => e)) as AppError);
    expect(errors.slice(0, 4).map((e) => e.code)).toEqual(Array(4).fill('OTP_INVALID'));
    expect(errors[0]!.params).toEqual({ attemptsLeft: 4 });
    expect(errors[4]!.code).toBe('OTP_BLOCKED');
    expect(await code(service.verify(PHONE, sent[0]!))).toBe('OTP_BLOCKED');
    expect(await code(service.request(PHONE, {}))).toBe('OTP_BLOCKED');
    store.now += 901_000;
    await service.request(PHONE, {});
    await expect(service.verify(PHONE, sent[1]!)).resolves.toBeUndefined();
  });

  it('enforces the hourly cap per phone and per IP', async () => {
    const phoneCap = setup({ OTP_HOURLY_CAP_PER_PHONE: '2', OTP_RESEND_SECONDS: '1' });
    for (let i = 0; i < 2; i++) {
      await phoneCap.service.request(PHONE, {});
      phoneCap.store.now += 2_000;
    }
    expect(await code(phoneCap.service.request(PHONE, {}))).toBe('OTP_HOURLY_LIMIT_REACHED');

    const ipCap = setup({ OTP_HOURLY_CAP_PER_IP: '1' });
    await ipCap.service.request('+962791111111', { ip: '9.9.9.9' });
    expect(await code(ipCap.service.request('+962792222222', { ip: '9.9.9.9' }))).toBe('OTP_HOURLY_LIMIT_REACHED');
  });

  it('rolls back the reservation when delivery fails', async () => {
    const { service, send, store } = setup({ OTP_HOURLY_CAP_PER_PHONE: '1' });
    send.mockRejectedValueOnce(new AppError('OTP_DELIVERY_FAILED'));
    expect(await code(service.request(PHONE, {}))).toBe('OTP_DELIVERY_FAILED');
    expect(await store.get(`otp:code:${PHONE}`)).toBeNull();
    // Neither the cooldown nor the hourly quota was consumed by the failed send.
    await expect(service.request(PHONE, {})).resolves.toBeDefined();
  });

  it('lets only one of two concurrent verifications succeed', async () => {
    const { service, sent } = setup();
    await service.request(PHONE, {});
    const results = await Promise.allSettled([service.verify(PHONE, sent[0]!), service.verify(PHONE, sent[0]!)]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  });
});

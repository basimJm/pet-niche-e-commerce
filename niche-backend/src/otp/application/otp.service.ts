import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { AppConfig } from '../../shared/config/app-config.module.js';
import { AppError } from '../../shared/domain/app-error.js';
import { OtpSender } from './otp-sender.js';
import { OtpStore } from './otp-store.js';

const HOUR_SECONDS = 3600;

@Injectable()
export class OtpService {
  constructor(
    private readonly config: AppConfig,
    private readonly store: OtpStore,
    private readonly sender: OtpSender,
  ) {}

  private hash(phone: string, code: string) {
    return createHmac('sha256', this.config.get('OTP_HASH_SECRET')).update(`${phone}:${code}`).digest('hex');
  }

  private generateCode() {
    if (this.config.get('OTP_FIXED_CODE_ENABLED')) return this.config.get('OTP_FIXED_CODE');
    return randomInt(0, 1_000_000).toString().padStart(6, '0');
  }

  private async assertNotBlocked(phone: string) {
    const seconds = await this.store.ttl(`otp:block:${phone}`);
    if (seconds > 0) {
      throw new AppError('OTP_BLOCKED', { params: { seconds }, retryAfterSeconds: seconds });
    }
  }

  async request(phone: string, context: { ip?: string }): Promise<{ resendAfterSeconds: number; expiresInSeconds: number }> {
    await this.assertNotBlocked(phone);

    const resend = this.config.get('OTP_RESEND_SECONDS');
    const cooldownKey = `otp:cooldown:${phone}`;
    if (!(await this.store.setIfAbsent(cooldownKey, '1', resend))) {
      const seconds = Math.max(1, await this.store.ttl(cooldownKey));
      throw new AppError('OTP_RESEND_TOO_SOON', { params: { seconds }, retryAfterSeconds: seconds });
    }

    const reserved: string[] = [];
    const rollback = async () => {
      await Promise.all([this.store.del(cooldownKey), ...reserved.map((key) => this.store.decr(key))]);
    };

    try {
      const caps: Array<[string, number]> = [
        [`otp:hour:phone:${phone}`, this.config.get('OTP_HOURLY_CAP_PER_PHONE')],
        ...(context.ip
          ? ([[`otp:hour:ip:${context.ip}`, this.config.get('OTP_HOURLY_CAP_PER_IP')]] as Array<[string, number]>)
          : []),
      ];
      for (const [key, cap] of caps) {
        const count = await this.store.incr(key, HOUR_SECONDS);
        reserved.push(key);
        if (count > cap) {
          const seconds = Math.max(1, await this.store.ttl(key));
          throw new AppError('OTP_HOURLY_LIMIT_REACHED', { params: { seconds }, retryAfterSeconds: seconds });
        }
      }

      const code = this.generateCode();
      const ttl = this.config.get('OTP_TTL_SECONDS');
      await this.store.set(`otp:code:${phone}`, this.hash(phone, code), ttl);
      try {
        await this.sender.send(phone, code, context);
      } catch (error) {
        await this.store.del(`otp:code:${phone}`);
        throw error;
      }
      return { resendAfterSeconds: resend, expiresInSeconds: ttl };
    } catch (error) {
      await rollback();
      throw error;
    }
  }

  /** Verifies and consumes the code. Throws OTP_* errors; resolves on success. */
  async verify(phone: string, code: string): Promise<void> {
    await this.assertNotBlocked(phone);

    const stored = await this.store.get(`otp:code:${phone}`);
    if (!stored) throw new AppError('OTP_EXPIRED');

    const expected = Buffer.from(stored, 'hex');
    const actual = Buffer.from(this.hash(phone, code), 'hex');
    const matches = expected.length === actual.length && timingSafeEqual(expected, actual);

    const attemptsKey = `otp:attempts:${phone}`;
    if (!matches) {
      const max = this.config.get('OTP_MAX_ATTEMPTS');
      const block = this.config.get('OTP_BLOCK_SECONDS');
      const attempts = await this.store.incr(attemptsKey, block);
      if (attempts >= max) {
        await this.store.set(`otp:block:${phone}`, '1', block);
        await Promise.all([this.store.del(`otp:code:${phone}`), this.store.del(attemptsKey)]);
        throw new AppError('OTP_BLOCKED', { params: { seconds: block }, retryAfterSeconds: block });
      }
      throw new AppError('OTP_INVALID', { params: { attemptsLeft: max - attempts } });
    }

    // Only one concurrent verifier can remove the code, which makes it single use.
    if (!(await this.store.del(`otp:code:${phone}`))) throw new AppError('OTP_EXPIRED');
    await this.store.del(attemptsKey);
  }
}

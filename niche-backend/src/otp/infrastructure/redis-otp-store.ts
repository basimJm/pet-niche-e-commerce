import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { REDIS } from '../../shared/infrastructure/redis/redis.module.js';
import { OtpStore } from '../application/otp-store.js';

const INCR_SCRIPT = `
local count = redis.call('INCR', KEYS[1])
if count == 1 or redis.call('TTL', KEYS[1]) < 0 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return count
`;

@Injectable()
export class RedisOtpStore extends OtpStore {
  constructor(@Inject(REDIS) private readonly redis: Redis) {
    super();
  }

  get(key: string) {
    return this.redis.get(key);
  }

  async set(key: string, value: string, ttlSeconds: number) {
    await this.redis.set(key, value, 'EX', ttlSeconds);
  }

  async setIfAbsent(key: string, value: string, ttlSeconds: number) {
    return (await this.redis.set(key, value, 'EX', ttlSeconds, 'NX')) === 'OK';
  }

  async incr(key: string, ttlSeconds: number) {
    return (await this.redis.eval(INCR_SCRIPT, 1, key, ttlSeconds)) as number;
  }

  async decr(key: string) {
    await this.redis.decr(key);
  }

  async del(key: string) {
    return (await this.redis.del(key)) > 0;
  }

  async ttl(key: string) {
    return Math.max(0, await this.redis.ttl(key));
  }
}

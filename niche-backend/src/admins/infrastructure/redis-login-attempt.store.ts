import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { REDIS } from '../../shared/infrastructure/redis/redis.module.js';
import { LoginAttemptStore } from '../application/admin.repository.js';

const FAIL_SCRIPT = `
local count = redis.call('INCR', KEYS[1])
if count == 1 or redis.call('TTL', KEYS[1]) < 0 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return count
`;

@Injectable()
export class RedisLoginAttemptStore extends LoginAttemptStore {
  constructor(@Inject(REDIS) private readonly redis: Redis) {
    super();
  }

  async failures(key: string) {
    return Number((await this.redis.get(`login:${key}`)) ?? 0);
  }

  async recordFailure(key: string, windowSeconds: number) {
    return (await this.redis.eval(FAIL_SCRIPT, 1, `login:${key}`, windowSeconds)) as number;
  }

  async reset(key: string) {
    await this.redis.del(`login:${key}`);
  }

  async ttl(key: string) {
    return Math.max(0, await this.redis.ttl(`login:${key}`));
  }
}

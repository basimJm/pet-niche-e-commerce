import {
  Global,
  Inject,
  Injectable,
  Module,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { Redis } from 'ioredis';
import { AppConfig } from '../../config/app-config.module.js';

export const REDIS = Symbol('REDIS');

@Injectable()
class RedisShutdown implements OnApplicationShutdown {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async onApplicationShutdown(): Promise<void> {
    await this.redis.quit().catch(() => this.redis.disconnect());
  }
}

@Global()
@Module({
  providers: [
    {
      provide: REDIS,
      inject: [AppConfig],
      // Fails the boot if Redis is unreachable: OTP, rate limits and queues depend on it.
      useFactory: async (config: AppConfig) => {
        const client = new Redis(config.get('REDIS_URL'), {
          connectTimeout: config.get('REDIS_CONNECT_TIMEOUT_MS'),
          maxRetriesPerRequest: 2,
          lazyConnect: true,
        });
        client.on('error', () => undefined);
        try {
          await client.connect();
        } catch (error) {
          client.disconnect();
          throw new Error(`Cannot connect to Redis: ${(error as Error).message}`);
        }
        return client;
      },
    },
    RedisShutdown,
  ],
  exports: [REDIS],
})
export class RedisModule {}

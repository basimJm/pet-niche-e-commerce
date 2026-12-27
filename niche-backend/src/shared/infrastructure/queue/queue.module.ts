import { Global, Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { AppConfig } from '../../config/app-config.module.js';
import { redisConnectionFromUrl } from './redis-connection.js';

/** BullMQ connection shared by every queue; the queue names live in queue-names.ts. */
@Global()
@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [AppConfig],
      useFactory: (config: AppConfig) => ({ connection: redisConnectionFromUrl(config.get('REDIS_URL')) }),
    }),
  ],
  exports: [BullModule],
})
export class QueueModule {}

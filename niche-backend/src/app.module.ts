import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { AdminApiModule } from './admin/admin-api.module.js';
import { CustomerApiModule } from './customer/customer-api.module.js';
import { AppConfigModule } from './shared/config/app-config.module.js';
import { MailModule } from './shared/infrastructure/mail/mail.module.js';
import { SettingsModule } from './settings/settings.module.js';
import { CoreModule } from './shared/core.module.js';
import { I18nModule } from './shared/i18n/i18n.service.js';
import { MongoModule } from './shared/infrastructure/mongo/mongo.module.js';
import { OutboxModule } from './shared/infrastructure/outbox/outbox.module.js';
import { QueueModule } from './shared/infrastructure/queue/queue.module.js';
import { RedisModule } from './shared/infrastructure/redis/redis.module.js';
import { LoggingModule } from './shared/logging/logging.module.js';
import { SharedApiModule } from './shared/api/shared-api.module.js';

@Module({
  imports: [
    AppConfigModule,
    ScheduleModule.forRoot(),
    I18nModule,
    LoggingModule,
    MongoModule,
    RedisModule,
    QueueModule,
    MailModule,
    SettingsModule,
    OutboxModule,
    CoreModule,
    SharedApiModule,
    CustomerApiModule,
    AdminApiModule,
  ],
})
export class AppModule {}

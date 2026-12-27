import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { SearchIndexer } from './search/application/search-indexer.js';
import { SearchModule } from './search/search.module.js';
import { AppConfigModule } from './shared/config/app-config.module.js';
import { SettingsModule } from './settings/settings.module.js';
import { MailModule } from './shared/infrastructure/mail/mail.module.js';
import { OutboxModule } from './shared/infrastructure/outbox/outbox.module.js';
import { MongoModule } from './shared/infrastructure/mongo/mongo.module.js';
import { QueueModule } from './shared/infrastructure/queue/queue.module.js';
import { RedisModule } from './shared/infrastructure/redis/redis.module.js';

@Module({ imports: [AppConfigModule, MongoModule, RedisModule, QueueModule, ScheduleModule.forRoot(), MailModule, SettingsModule, OutboxModule, SearchModule] })
class SearchReindexModule {}

const app = await NestFactory.createApplicationContext(SearchReindexModule, { logger: ['error', 'warn'] });
try {
  const indexed = await app.get(SearchIndexer).reindexAll();
  console.log(`Reindexed ${indexed} products`);
} finally {
  await app.close();
}

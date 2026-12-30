import { NestFactory } from '@nestjs/core';
import { getConnectionToken } from '@nestjs/mongoose';
import { Module } from '@nestjs/common';
import type { Connection } from 'mongoose';
import { migrateReservations } from './migrations/reservations.js';
import { AppConfigModule } from './shared/config/app-config.module.js';
import { MongoModule } from './shared/infrastructure/mongo/mongo.module.js';

@Module({ imports: [AppConfigModule, MongoModule] })
class MigrationModule {}

const app = await NestFactory.createApplicationContext(MigrationModule, { logger: ['error', 'warn'] });
try {
  console.log(JSON.stringify(await migrateReservations(app.get<Connection>(getConnectionToken()))));
} finally {
  await app.close();
}

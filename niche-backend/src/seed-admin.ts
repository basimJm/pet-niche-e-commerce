import { NestFactory } from '@nestjs/core';
import { AdminsModule } from './admins/admins.module.js';
import { AdminAuthService } from './admins/application/admin-auth.service.js';
import { AppConfig, AppConfigModule } from './shared/config/app-config.module.js';
import { MongoModule } from './shared/infrastructure/mongo/mongo.module.js';
import { RedisModule } from './shared/infrastructure/redis/redis.module.js';
import { Module } from '@nestjs/common';

@Module({ imports: [AppConfigModule, MongoModule, RedisModule, AdminsModule] })
class SeedAdminModule {}

const app = await NestFactory.createApplicationContext(SeedAdminModule, { logger: ['error', 'warn'] });
try {
  const config = app.get(AppConfig);
  const email = config.get('ADMIN_SEED_EMAIL');
  const password = config.get('ADMIN_SEED_PASSWORD');
  if (!email || !password) throw new Error('ADMIN_SEED_EMAIL and ADMIN_SEED_PASSWORD must be set');
  if (config.isProduction && /change-?me/i.test(password)) throw new Error('ADMIN_SEED_PASSWORD is a placeholder; set a real password for production');
  const { created } = await app.get(AdminAuthService).ensureAdmin(email, password, 'Owner');
  console.log(created ? `Admin created: ${email}` : `Admin already exists: ${email}`);
} finally {
  await app.close();
}

import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { SessionsModule } from '../sessions/sessions.module.js';
import { AdminRepository, LoginAttemptStore } from './application/admin.repository.js';
import { AdminAuthService } from './application/admin-auth.service.js';
import { AdminDoc, AdminSchema } from './infrastructure/admin.schema.js';
import { MongoAdminRepository } from './infrastructure/mongo-admin.repository.js';
import { RedisLoginAttemptStore } from './infrastructure/redis-login-attempt.store.js';

@Module({
  imports: [SessionsModule, MongooseModule.forFeature([{ name: AdminDoc.name, schema: AdminSchema }])],
  providers: [
    AdminAuthService,
    { provide: AdminRepository, useClass: MongoAdminRepository },
    { provide: LoginAttemptStore, useClass: RedisLoginAttemptStore },
  ],
  exports: [AdminAuthService],
})
export class AdminsModule {}

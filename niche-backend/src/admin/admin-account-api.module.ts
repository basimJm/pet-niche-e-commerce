import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { AdminAuthController } from './auth/admin-auth.controller.js';
import { AdminCustomersController } from './customers/admin-customers.controller.js';

@Module({
  imports: [AuthModule],
  controllers: [AdminAuthController, AdminCustomersController],
})
export class AdminAccountApiModule {}

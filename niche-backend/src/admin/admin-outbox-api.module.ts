import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { AdminOutboxController } from './outbox/admin-outbox.controller.js';

@Module({ imports: [AuthModule], controllers: [AdminOutboxController] })
export class AdminOutboxApiModule {}

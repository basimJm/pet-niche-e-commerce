import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { AdminSettingsController } from './settings/admin-settings.controller.js';

@Module({ imports: [AuthModule], controllers: [AdminSettingsController] })
export class AdminSettingsApiModule {}

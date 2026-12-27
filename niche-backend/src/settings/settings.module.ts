import { Global, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { SettingsRepository } from './application/settings.repository.js';
import { SettingsService } from './application/settings.service.js';
import { MongoSettingsRepository } from './infrastructure/mongo-settings.repository.js';
import { SettingDoc, SettingSchema } from './infrastructure/setting.schema.js';

@Global()
@Module({
  imports: [MongooseModule.forFeature([{ name: SettingDoc.name, schema: SettingSchema }])],
  providers: [SettingsService, { provide: SettingsRepository, useClass: MongoSettingsRepository }],
  exports: [SettingsService],
})
export class SettingsModule {}

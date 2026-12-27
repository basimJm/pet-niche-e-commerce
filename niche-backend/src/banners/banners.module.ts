import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { MediaModule } from '../media/media.module.js';
import { BannerRepository } from './application/banner.repository.js';
import { BannerService } from './application/banner.service.js';
import { BannerDoc, BannerSchema } from './infrastructure/banner.schema.js';
import { MongoBannerRepository } from './infrastructure/mongo-banner.repository.js';

@Module({
  imports: [MediaModule, MongooseModule.forFeature([{ name: BannerDoc.name, schema: BannerSchema }])],
  providers: [BannerService, { provide: BannerRepository, useClass: MongoBannerRepository }],
  exports: [BannerService],
})
export class BannersModule {}

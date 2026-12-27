import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AppConfig } from '../shared/config/app-config.module.js';
import { MediaService } from './application/media.service.js';
import { CdnPurger, ContentSniffer, ImageProcessor, MediaRepository, ObjectStorage } from './application/ports.js';
import { CloudflareCdnPurger } from './infrastructure/cloudflare-cdn-purger.js';
import { FileTypeSniffer } from './infrastructure/file-type-sniffer.js';
import { LocalObjectStorage } from './infrastructure/local-object-storage.js';
import { MediaDoc, MediaSchema } from './infrastructure/media.schema.js';
import { MongoMediaRepository } from './infrastructure/mongo-media.repository.js';
import { OrphanCleanupJob } from './infrastructure/orphan-cleanup.job.js';
import { R2ObjectStorage } from './infrastructure/r2-object-storage.js';
import { SharpImageProcessor } from './infrastructure/sharp-image-processor.js';

@Module({
  imports: [MongooseModule.forFeature([{ name: MediaDoc.name, schema: MediaSchema }])],
  providers: [
    MediaService,
    OrphanCleanupJob,
    { provide: MediaRepository, useClass: MongoMediaRepository },
    {
      provide: ObjectStorage,
      inject: [AppConfig],
      useFactory: (config: AppConfig) =>
        config.get('STORAGE_DRIVER') === 'r2' ? new R2ObjectStorage(config) : new LocalObjectStorage(config),
    },
    { provide: CdnPurger, useClass: CloudflareCdnPurger },
    { provide: ImageProcessor, useClass: SharpImageProcessor },
    { provide: ContentSniffer, useClass: FileTypeSniffer },
  ],
  exports: [MediaService],
})
export class MediaModule {}

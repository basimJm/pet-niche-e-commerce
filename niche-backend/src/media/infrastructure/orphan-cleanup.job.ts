import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import { AppConfig } from '../../shared/config/app-config.module.js';
import { MediaService } from '../application/media.service.js';

/** Removes media that was uploaded but never attached (or was released) for longer than the TTL. */
@Injectable()
export class OrphanCleanupJob implements OnModuleInit {
  private readonly logger = new Logger(OrphanCleanupJob.name);

  constructor(
    private readonly config: AppConfig,
    private readonly media: MediaService,
    private readonly registry: SchedulerRegistry,
  ) {}

  onModuleInit() {
    if (this.config.get('NODE_ENV') === 'test') return;
    const timer = setInterval(() => void this.run(), this.config.get('MEDIA_CLEANUP_INTERVAL_MINUTES') * 60_000);
    this.registry.addInterval('media-orphan-cleanup', timer);
  }

  async run() {
    try {
      const removed = await this.media.cleanupOrphans();
      if (removed) this.logger.log({ removed }, 'orphan media removed');
    } catch (error) {
      this.logger.error({ err: error }, 'orphan media cleanup failed');
    }
  }
}

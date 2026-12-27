import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { Mailer } from '../../application/mailer.js';
import { AppConfig } from '../../config/app-config.module.js';
import { REDIS } from '../redis/redis.module.js';

/** Logs a background job that failed after every retry and emails the admin, at most once per source per throttle window. */
@Injectable()
export class FailureAlerts {
  private readonly logger = new Logger(FailureAlerts.name);

  constructor(
    private readonly config: AppConfig,
    private readonly mailer: Mailer,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  async jobFailed(source: string, job: string, reference: string, reason: string): Promise<void> {
    this.logger.error({ source, job, reference, reason }, 'background job failed after all retries');
    const to = this.config.get('ADMIN_ALERT_EMAIL');
    if (!to) return;
    try {
      const minutes = this.config.get('JOB_ALERT_THROTTLE_MINUTES');
      const first = await this.redis.set(`alert:throttle:${source}`, '1', 'EX', minutes * 60, 'NX');
      if (first !== 'OK') return;
      await this.mailer.send({
        to,
        subject: `[${this.config.get('BRAND_NAME_EN')}] ${source} jobs are failing`,
        text: `A ${source} job failed after all retries.\n\nJob: ${job}\nReference: ${reference}\nReason: ${reason}\n\nThe event is kept as failed. It is retried automatically, or you can retry it now with POST /admin/outbox/retry. Further alerts for ${source} are suppressed for ${minutes} minutes.`,
      });
    } catch (error) {
      this.logger.error({ err: error }, 'could not send the failure alert');
    }
  }
}

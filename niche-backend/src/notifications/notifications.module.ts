import { BullModule, InjectQueue } from '@nestjs/bullmq';
import { Module, type OnModuleInit } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import type { Queue } from 'bullmq';
import { FailureAlerts } from '../shared/infrastructure/alerts/failure-alerts.js';
import { OutboxPublishers } from '../shared/infrastructure/outbox/outbox-dispatcher.js';
import { NOTIFICATIONS_QUEUE } from '../shared/infrastructure/queue/queue-names.js';
import { BroadcastProcessor } from './broadcast.processor.js';
import { BroadcastPublisher } from './broadcast.publisher.js';
import { BroadcastDoc, BroadcastSchema } from './broadcast.schema.js';
import { BroadcastService } from './broadcast.service.js';
import { NotificationDoc, NotificationSchema } from './notification.schema.js';
import { NotificationService } from './notification.service.js';

@Module({
  imports: [
    BullModule.registerQueue({ name: NOTIFICATIONS_QUEUE }),
    MongooseModule.forFeature([
      { name: NotificationDoc.name, schema: NotificationSchema },
      { name: BroadcastDoc.name, schema: BroadcastSchema },
    ]),
  ],
  providers: [NotificationService, BroadcastService, BroadcastPublisher, BroadcastProcessor, FailureAlerts],
  exports: [NotificationService, BroadcastService],
})
export class NotificationsModule implements OnModuleInit {
  constructor(
    private readonly publishers: OutboxPublishers,
    private readonly publisher: BroadcastPublisher,
    @InjectQueue(NOTIFICATIONS_QUEUE) _queue: Queue,
  ) {}

  onModuleInit() {
    this.publishers.register(this.publisher);
  }
}

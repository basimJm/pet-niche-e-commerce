import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Inject, Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import type { Redis } from 'ioredis';
import { NotificationService } from '../../notifications/notification.service.js';
import { Mailer } from '../../shared/application/mailer.js';
import { Outbox } from '../../shared/application/outbox.js';
import { FailureAlerts } from '../../shared/infrastructure/alerts/failure-alerts.js';
import { AppConfig } from '../../shared/config/app-config.module.js';
import { ORDERS_QUEUE } from '../../shared/infrastructure/queue/queue-names.js';
import { REDIS } from '../../shared/infrastructure/redis/redis.module.js';
import { OrderRepository } from '../application/order.repository.js';
import { ORDER_CONFIRMED_EVENT, ORDER_STATUS_CHANGED_EVENT } from '../application/order-workflow.js';
import type { OrderJob } from './order-events.publisher.js';

const LABELS: Record<string, { ar: string; en: string }> = {
  RECEIVED: { ar: 'تم استلام الطلب', en: 'Received' },
  CONFIRMED: { ar: 'تم تأكيد الطلب', en: 'Confirmed' },
  PREPARING: { ar: 'جاري تجهيز الطلب', en: 'Preparing' },
  ON_THE_WAY: { ar: 'طلبك في الطريق', en: 'On the way' },
  DELIVERED: { ar: 'تم التوصيل', en: 'Delivered' },
  CANCELLED: { ar: 'تم إلغاء الطلب', en: 'Cancelled' },
  REJECTED: { ar: 'تم رفض الطلب', en: 'Rejected' },
  DELIVERY_FAILED: { ar: 'تعذر التوصيل', en: 'Delivery failed' },
  RETURNED: { ar: 'تم إرجاع الطلب', en: 'Returned' },
  REFUNDED: { ar: 'تم استرداد المبلغ', en: 'Refunded' },
};

/** After-commit work for orders: admin email, customer notifications and counters. All steps are idempotent. */
@Processor(ORDERS_QUEUE)
export class OrderProcessor extends WorkerHost {
  private readonly logger = new Logger(OrderProcessor.name);

  constructor(
    private readonly config: AppConfig,
    private readonly orders: OrderRepository,
    private readonly notifications: NotificationService,
    private readonly mailer: Mailer,
    private readonly outbox: Outbox,
    private readonly alerts: FailureAlerts,
    @Inject(REDIS) private readonly redis: Redis,
  ) {
    super();
  }

  async process(job: Job<OrderJob>): Promise<void> {
    const { orderId, entryId, eventId } = job.data;
    const order = await this.orders.findById(orderId);
    if (!order) return;

    if (job.name === ORDER_CONFIRMED_EVENT) {
      const to = this.config.get('ADMIN_ORDER_EMAIL') ?? this.config.get('ADMIN_ALERT_EMAIL');
      // The SET NX marker makes the email and the counter happen once even if the job is retried after a partial run.
      const first = await this.redis.set(`orders:confirmed:${orderId}`, '1', 'EX', 7 * 86_400, 'NX');
      if (first === 'OK') {
        const day = order.createdAt.toISOString().slice(0, 10);
        await this.redis.hincrby(`orders:daily:${day}`, 'count', 1);
        await this.redis.hincrby(`orders:daily:${day}`, 'total', order.total);
        if (to) {
          await this.mailer
            .send({ to, subject: `New order ${order.orderNumber}`, text: `Order ${order.orderNumber} was placed.\nTotal: ${order.total} fils\nItems: ${order.items.length}` })
            .catch(async (error: unknown) => {
              await this.redis.del(`orders:confirmed:${orderId}`);
              throw error;
            });
        }
      }
      await this.notifications.create({
        customerId: order.customerId,
        type: 'order.status',
        title: LABELS.RECEIVED!,
        body: { ar: `طلبك رقم ${order.orderNumber}`, en: `Your order ${order.orderNumber}` },
        data: { orderNumber: order.orderNumber },
        sourceKey: `order:${orderId}:created`,
      });
    } else if (job.name === ORDER_STATUS_CHANGED_EVENT && entryId) {
      const entry = order.timeline.find((e) => e.id === entryId);
      if (!entry) return;
      if (entry.kind === 'CORRECTION') {
        if (entry.corrects) {
          await this.notifications.retractBySource(`order:${orderId}:${entry.corrects}`);
          await this.notifications.retractBySource(`order:${orderId}:${entry.corrects}:rate`);
        }
      } else if (!order.timeline.some((e) => e.corrects === entryId)) {
        const label = LABELS[entry.customerStatus] ?? LABELS.RECEIVED!;
        await this.notifications.create({
          customerId: order.customerId,
          type: 'order.status',
          title: label,
          body: { ar: `طلبك رقم ${order.orderNumber}`, en: `Your order ${order.orderNumber}` },
          data: { orderNumber: order.orderNumber },
          sourceKey: `order:${orderId}:${entryId}`,
        });
        if (entry.customerStatus === 'DELIVERED') {
          await this.notifications.create({
            customerId: order.customerId,
            type: 'order.rate',
            title: { ar: 'قيّم مشترياتك', en: 'Rate your purchase' },
            body: { ar: `كيف كانت تجربتك مع الطلب ${order.orderNumber}؟`, en: `How was your order ${order.orderNumber}?` },
            data: { orderNumber: order.orderNumber },
            sourceKey: `order:${orderId}:${entryId}:rate`,
          });
        }
      }
    }
    await this.outbox.markProcessed([eventId], new Date());
  }

  @OnWorkerEvent('failed')
  async onFailed(job: Job<OrderJob> | undefined, error: Error) {
    if (!job || job.attemptsMade < (job.opts.attempts ?? 1)) return;
    await this.outbox.markFailed([job.data.eventId], error.message, new Date()).catch((err: unknown) => this.logger.error({ err }, 'could not mark the order event failed'));
    await this.alerts.jobFailed('orders', job.name, job.data.orderId, error.message);
  }
}

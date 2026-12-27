import { Inject, Injectable } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, type Connection, type Model } from 'mongoose';
import { Outbox } from '../shared/application/outbox.js';
import type { PageRequest } from '../shared/application/pagination.js';
import { UNIT_OF_WORK, type UnitOfWork } from '../shared/application/unit-of-work.js';
import { AppConfig } from '../shared/config/app-config.module.js';
import { AppError } from '../shared/domain/app-error.js';
import { currentSession } from '../shared/infrastructure/mongo/mongo-unit-of-work.js';
import { BroadcastDoc } from './broadcast.schema.js';
import { NotificationService } from './notification.service.js';

export const BROADCAST_EVENT = 'notification.broadcast';

export interface BroadcastView {
  id: string;
  title: { ar: string; en: string };
  body: { ar: string; en: string };
  data: Record<string, string>;
  status: 'pending' | 'sending' | 'sent';
  delivered: number;
  createdAt: Date;
  completedAt: Date | null;
}

const toView = (d: BroadcastDoc & { id: string }): BroadcastView => ({
  id: d.id, title: d.title, body: d.body, data: d.data, status: d.status, delivered: d.delivered, createdAt: d.createdAt, completedAt: d.completedAt,
});

/** Admin offers sent to every active customer. The fan-out runs in a queue job, so the request returns at once. */
@Injectable()
export class BroadcastService {
  constructor(
    @InjectModel(BroadcastDoc.name) private readonly model: Model<BroadcastDoc>,
    @InjectConnection() private readonly connection: Connection,
    private readonly notifications: NotificationService,
    private readonly outbox: Outbox,
    private readonly config: AppConfig,
    @Inject(UNIT_OF_WORK) private readonly uow: UnitOfWork,
  ) {}

  /** The broadcast and its outbox event commit together, so an accepted offer is never lost. */
  create(input: { title: { ar: string; en: string }; body: { ar: string; en: string }; data?: Record<string, string> }, adminId: string): Promise<BroadcastView> {
    return this.uow.run(async () => {
      const [doc] = await this.model.create([{ ...input, data: input.data ?? {}, createdBy: adminId }], { session: currentSession() });
      await this.outbox.append(BROADCAST_EVENT, doc!.id as string);
      return toView(doc!);
    });
  }

  async list(page: PageRequest) {
    const [docs, total] = await Promise.all([this.model.find().sort({ createdAt: -1, _id: -1 }).skip(page.skip).limit(page.limit), this.model.countDocuments()]);
    return { items: docs.map(toView), total };
  }

  async get(id: string): Promise<BroadcastView> {
    const doc = isValidObjectId(id) ? await this.model.findById(id) : null;
    if (!doc) throw new AppError('RESOURCE_NOT_FOUND');
    return toView(doc);
  }

  /**
   * Walks active customers by id in batches and creates one notification each. The sourceKey makes
   * every batch safe to repeat, so a retried job only adds the recipients that are still missing.
   */
  async deliver(id: string, now = new Date()): Promise<number> {
    const doc = await this.model.findById(id);
    if (!doc) return 0;
    const customers = this.connection.collection('customers');
    const batch = this.config.get('NOTIFICATION_BROADCAST_BATCH_SIZE');
    await this.model.updateOne({ _id: id, status: 'pending' }, { $set: { status: 'sending' } });
    let total = 0;
    let after: unknown;
    for (;;) {
      const rows = await customers.find({ status: 'active', ...(after ? { _id: { $gt: after } } : {}) } as never, { projection: { _id: 1 } }).sort({ _id: 1 }).limit(batch).toArray();
      if (!rows.length) break;
      await this.notifications.createMany(
        rows.map((r) => ({ customerId: String(r._id), type: 'offer', title: doc.title, body: doc.body, data: doc.data, sourceKey: `broadcast:${id}:${String(r._id)}` })),
      );
      total += rows.length;
      after = rows[rows.length - 1]!._id;
      if (rows.length < batch) break;
    }
    await this.model.updateOne({ _id: id }, { $set: { status: 'sent', delivered: total, completedAt: now } });
    return total;
  }
}

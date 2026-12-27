import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, type Model } from 'mongoose';
import type { PageRequest } from '../shared/application/pagination.js';
import { NotificationDoc } from './notification.schema.js';

export interface NewNotification {
  customerId: string;
  type: string;
  title: { ar: string; en: string };
  body: { ar: string; en: string };
  data?: Record<string, string>;
  sourceKey: string;
}

export interface StoredNotification {
  id: string;
  type: string;
  title: { ar: string; en: string };
  body: { ar: string; en: string };
  data: Record<string, string>;
  read: boolean;
  createdAt: Date;
}

@Injectable()
export class NotificationService {
  constructor(@InjectModel(NotificationDoc.name) private readonly model: Model<NotificationDoc>) {}

  /** Idempotent: a second call with the same sourceKey is a no-op. */
  async create(input: NewNotification): Promise<void> {
    await this.model.updateOne({ sourceKey: input.sourceKey }, { $setOnInsert: { ...input, retracted: false, readAt: null } }, { upsert: true });
  }

  /** Hides the notification of a status change that an admin later corrected. */
  async retractBySource(sourceKey: string): Promise<void> {
    await this.model.updateOne({ sourceKey }, { $set: { retracted: true } });
  }

  /** Only the customer's own notifications, newest first, without retracted ones. */
  async list(customerId: string, filter: { unread?: boolean }, page: PageRequest): Promise<{ items: StoredNotification[]; total: number }> {
    const query = { customerId, retracted: false, ...(filter.unread ? { readAt: null } : {}) };
    const [docs, total] = await Promise.all([
      this.model.find(query).sort({ createdAt: -1, _id: -1 }).skip(page.skip).limit(page.limit),
      this.model.countDocuments(query),
    ]);
    return {
      items: docs.map((d) => ({ id: d.id as string, type: d.type, title: d.title, body: d.body, data: d.data, read: d.readAt !== null, createdAt: (d as unknown as { createdAt: Date }).createdAt })),
      total,
    };
  }

  unreadCount(customerId: string): Promise<number> {
    return this.model.countDocuments({ customerId, retracted: false, readAt: null });
  }

  /** False when the notification does not exist or belongs to someone else. */
  async markRead(customerId: string, id: string, now = new Date()): Promise<boolean> {
    if (!isValidObjectId(id)) return false;
    const found = await this.model.findOne({ _id: id, customerId, retracted: false }, { _id: 1 });
    if (!found) return false;
    await this.model.updateOne({ _id: id, readAt: null }, { $set: { readAt: now } });
    return true;
  }

  async markAllRead(customerId: string, now = new Date()): Promise<number> {
    return (await this.model.updateMany({ customerId, retracted: false, readAt: null }, { $set: { readAt: now } })).modifiedCount;
  }

  /** Inserts many at once; rows whose sourceKey exists are skipped, so a re-run adds only what is missing. */
  async createMany(items: NewNotification[]): Promise<void> {
    if (!items.length) return;
    await this.model.bulkWrite(items.map((i) => ({ updateOne: { filter: { sourceKey: i.sourceKey }, update: { $setOnInsert: { ...i, retracted: false, readAt: null } }, upsert: true } })), { ordered: false });
  }
}

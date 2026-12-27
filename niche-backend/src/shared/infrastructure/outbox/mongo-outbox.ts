import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type Model } from 'mongoose';
import { Outbox, type FailedOutboxEvent, type OutboxEvent, type OutboxStats } from '../../application/outbox.js';
import { currentSession } from '../mongo/mongo-unit-of-work.js';
import { OutboxEventDoc } from './outbox-event.schema.js';

type Raw = {
  _id: Types.ObjectId;
  type: string;
  aggregateId: string;
  payload: Record<string, unknown>;
  createdAt: Date;
  attempts: number;
};

const toEvent = (raw: Raw): OutboxEvent => ({
  id: raw._id.toString(),
  type: raw.type,
  aggregateId: raw.aggregateId,
  payload: raw.payload ?? {},
  createdAt: raw.createdAt,
  attempts: raw.attempts ?? 0,
});

const oids = (ids: string[]) => ids.map((id) => new Types.ObjectId(id));

@Injectable()
export class MongoOutbox extends Outbox {
  constructor(@InjectModel(OutboxEventDoc.name) private readonly model: Model<OutboxEventDoc>) {
    super();
  }

  async append(type: string, aggregateId: string, payload: Record<string, unknown> = {}) {
    const now = new Date();
    await this.model.create([{ type, aggregateId, payload, status: 'pending', nextAttemptAt: now, statusChangedAt: now }], {
      session: currentSession(),
    });
  }

  async claimPending(limit: number, now: Date) {
    const candidates = await this.model
      .find({ status: 'pending', nextAttemptAt: { $lte: now } }, { _id: 1 })
      .sort({ createdAt: 1 })
      .limit(limit)
      .lean<{ _id: Types.ObjectId }[]>();
    if (!candidates.length) return [];
    // Another dispatcher may claim some of them first; the token tells which ones are ours.
    const token = randomUUID();
    await this.model.updateMany(
      { _id: { $in: candidates.map((c) => c._id) }, status: 'pending' },
      { $set: { status: 'dispatching', claimToken: token, statusChangedAt: now }, $inc: { attempts: 1 } },
    );
    return (await this.model.find({ claimToken: token, status: 'dispatching' }).sort({ createdAt: 1 }).lean<Raw[]>()).map(toEvent);
  }

  async markDispatched(ids: string[], now: Date) {
    if (ids.length) await this.model.updateMany({ _id: { $in: oids(ids) }, status: 'dispatching' }, { $set: { status: 'dispatched', statusChangedAt: now, claimToken: null } });
  }

  async release(ids: string[], retryAt: Date) {
    if (!ids.length) return;
    await this.model.updateMany(
      { _id: { $in: oids(ids) } },
      { $set: { status: 'pending', nextAttemptAt: retryAt, statusChangedAt: new Date(), claimToken: null } },
    );
  }

  async markProcessed(ids: string[], now: Date) {
    if (ids.length) await this.model.updateMany({ _id: { $in: oids(ids) } }, { $set: { status: 'processed', statusChangedAt: now, lastError: null } });
  }

  async markFailed(ids: string[], reason: string, now: Date) {
    if (ids.length) {
      await this.model.updateMany(
        { _id: { $in: oids(ids) }, status: { $ne: 'processed' } },
        { $set: { status: 'failed', statusChangedAt: now, lastError: reason.slice(0, 500) } },
      );
    }
  }

  async requeueStuck(staleBefore: Date, failedBefore: Date, now: Date) {
    const stale = await this.model.updateMany(
      { status: { $in: ['dispatching', 'dispatched'] }, statusChangedAt: { $lt: staleBefore } },
      { $set: { status: 'pending', nextAttemptAt: now, statusChangedAt: now, claimToken: null } },
    );
    const failed = await this.model.updateMany(
      { status: 'failed', statusChangedAt: { $lt: failedBefore } },
      { $set: { status: 'pending', nextAttemptAt: now, statusChangedAt: now, claimToken: null } },
    );
    return stale.modifiedCount + failed.modifiedCount;
  }

  async listFailed(skip: number, limit: number) {
    const query = { status: 'failed' as const };
    const [rows, total] = await Promise.all([
      this.model.find(query).sort({ statusChangedAt: -1 }).skip(skip).limit(limit).lean<(Raw & { lastError: string | null; statusChangedAt: Date })[]>(),
      this.model.countDocuments(query),
    ]);
    const items: FailedOutboxEvent[] = rows.map((r) => ({
      id: r._id.toString(),
      type: r.type,
      aggregateId: r.aggregateId,
      attempts: r.attempts ?? 0,
      lastError: r.lastError ?? null,
      failedAt: r.statusChangedAt,
      createdAt: r.createdAt,
    }));
    return { items, total };
  }

  async retryFailed(ids: string[] | undefined, now: Date) {
    const filter = { status: 'failed' as const, ...(ids ? { _id: { $in: oids(ids) } } : {}) };
    const res = await this.model.updateMany(filter, { $set: { status: 'pending', nextAttemptAt: now, statusChangedAt: now, claimToken: null, lastError: null } });
    return res.modifiedCount;
  }

  async aggregatesChangedSince(type: string, since: Date) {
    return (await this.model.distinct('aggregateId', { type, createdAt: { $gte: since } })) as string[];
  }

  async stats(type: string, now: Date): Promise<OutboxStats> {
        const [pending, dispatched, failed, oldest] = await Promise.all([
      this.model.countDocuments({ type, status: { $in: ['pending', 'dispatching'] } }),
      this.model.countDocuments({ type, status: 'dispatched' }),
      this.model.countDocuments({ type, status: 'failed' }),
      this.model.findOne({ type, status: { $ne: 'processed' } }, { createdAt: 1 }).sort({ createdAt: 1 }).lean<{ createdAt: Date }>(),
    ]);
    return {
      pending,
      dispatched,
      failed,
      oldestUnprocessedSeconds: oldest ? Math.max(0, Math.round((now.getTime() - oldest.createdAt.getTime()) / 1000)) : 0,
    };
  }

  async purgeProcessed(before: Date) {
    return (await this.model.deleteMany({ status: 'processed', statusChangedAt: { $lt: before } })).deletedCount;
  }
}

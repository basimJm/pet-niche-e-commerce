import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { currentSession } from '../../shared/infrastructure/mongo/mongo-unit-of-work.js';
import { StockLedger, type StockMovementFilter } from '../application/stock-ledger.js';
import type { StockMovement, StockMovementType } from '../domain/stock-movement.js';
import { StockMovementDoc } from './stock-movement.schema.js';

const toDomain = (raw: StockMovementDoc & { _id?: { toString(): string } }): StockMovement => ({
  id: raw._id?.toString(),
  type: raw.type as StockMovementType,
  productId: raw.productId,
  variantId: raw.variantId,
  orderId: raw.orderId ?? undefined,
  itemId: raw.itemId ?? undefined,
  quantity: raw.quantity,
  availableDelta: raw.availableDelta,
  reservedDelta: raw.reservedDelta,
  availableBefore: raw.availableBefore,
  availableAfter: raw.availableAfter,
  reservedBefore: raw.reservedBefore,
  reservedAfter: raw.reservedAfter,
  actor: { type: raw.actor.type as StockMovement['actor']['type'], id: raw.actor.id ?? undefined },
  reason: raw.reason ?? undefined,
  at: raw.at,
});

@Injectable()
export class MongoStockLedger extends StockLedger {
  constructor(@InjectModel(StockMovementDoc.name) private readonly model: Model<StockMovementDoc>) {
    super();
  }

  async record(movements: StockMovement[]) {
    if (movements.length) await this.model.insertMany(movements, { session: currentSession() });
  }

  async listByVariant(variantId: string, limit: number) {
    return (await this.model.find({ variantId }).sort({ at: -1, _id: -1 }).limit(limit).lean<StockMovementDoc[]>()).map(toDomain);
  }

  async search(filter: StockMovementFilter, skip: number, limit: number) {
    const [rows, total] = await Promise.all([
      this.model.find(filter).sort({ at: -1, _id: -1 }).skip(skip).limit(limit).lean<StockMovementDoc[]>(),
      this.model.countDocuments(filter),
    ]);
    return { items: rows.map(toDomain), total };
  }

  async listByOrder(orderId: string) {
    return (await this.model.find({ orderId }).sort({ at: 1, _id: 1 }).lean<StockMovementDoc[]>()).map(toDomain);
  }
}

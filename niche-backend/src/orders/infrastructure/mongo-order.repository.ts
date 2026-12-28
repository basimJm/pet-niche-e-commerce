import { Injectable } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, type Connection, type Model, type QueryFilter } from 'mongoose';
import { AppConfig } from '../../shared/config/app-config.module.js';
import type { PageRequest, SortSpec } from '../../shared/application/pagination.js';
import { escapeRegex } from '../../shared/infrastructure/mongo/escape-regex.js';
import { currentSession } from '../../shared/infrastructure/mongo/mongo-unit-of-work.js';
import { IdempotencyStore, OrderRepository, type IdempotencyRecord, type NewOrder, type OrderFilter, type OrderGuard } from '../application/order.repository.js';
import type { Order, OrderSnapshot, TimelineEntry } from '../domain/order.js';
import type { OrderStatus } from '../domain/order-status.js';
import { IdempotencyDoc, OrderDoc } from './order.schema.js';

type Raw = OrderDoc & { _id: { toString(): string } };

const toDomain = (raw: Raw): Order => ({
  id: raw._id.toString(),
  orderNumber: raw.orderNumber,
  customerId: raw.customerId,
  status: raw.status as Order['status'],
  customerRank: raw.customerRank,
  preparationStarted: raw.preparationStarted,
  version: raw.version,
  items: raw.items as unknown as Order['items'],
  suppliers: raw.suppliers as unknown as Order['suppliers'],
  address: raw.address as unknown as Order['address'],
  source: raw.source as Order['source'],
  grossAmount: raw.grossAmount,
  discountAmount: raw.discountAmount,
  subtotal: raw.subtotal,
  deliveryFee: raw.deliveryFee,
  total: raw.total,
  notes: raw.notes,
  deliveryAttempts: raw.deliveryAttempts as unknown as Order['deliveryAttempts'],
  refunds: raw.refunds as unknown as Order['refunds'],
  returnKind: raw.returnKind as Order['returnKind'],
  refundedReturnUsed: raw.refundedReturnUsed,
  deliveredAt: raw.deliveredAt ?? null,
  timeline: raw.timeline as unknown as Order['timeline'],
  createdAt: raw.createdAt,
  updatedAt: raw.updatedAt,
});

@Injectable()
export class MongoOrderRepository extends OrderRepository {
  constructor(
    private readonly config: AppConfig,
    @InjectModel(OrderDoc.name) private readonly model: Model<OrderDoc>,
    @InjectConnection() private readonly connection: Connection,
  ) {
    super();
  }

  async nextNumber() {
    // Outside any transaction on purpose: a retried transaction must not hold the counter hot.
    const counter = await this.connection
      .collection<{ _id: string; seq: number }>('counters')
      .findOneAndUpdate({ _id: 'order' }, { $inc: { seq: 1 } }, { upsert: true, returnDocument: 'after' });
    const seq = counter?.seq ?? 1;
    return `${this.config.get('ORDER_NUMBER_PREFIX')}-${String(seq).padStart(this.config.get('ORDER_NUMBER_PADDING'), '0')}`;
  }

  async create(order: NewOrder) {
    const [created] = await this.model.create([order as unknown as OrderDoc], { session: currentSession() });
    return toDomain((created as unknown as { toObject(): Raw }).toObject());
  }

  async findById(id: string) {
    if (!isValidObjectId(id)) return null;
    const raw = await this.model.findById(id).session(currentSession() ?? null).lean<Raw>();
    return raw ? toDomain(raw) : null;
  }

  async findByIdOrNumber(idOrNumber: string, customerId?: string) {
    const match: QueryFilter<OrderDoc> = isValidObjectId(idOrNumber) ? { _id: idOrNumber } : { orderNumber: idOrNumber.toUpperCase() };
    if (customerId) match.customerId = customerId;
    const raw = await this.model.findOne(match).session(currentSession() ?? null).lean<Raw>();
    return raw ? toDomain(raw) : null;
  }

  async list(filter: OrderFilter, page: PageRequest, sort: SortSpec[]) {
    const query: QueryFilter<OrderDoc> = {};
    if (filter.customerId) query.customerId = filter.customerId;
    if (filter.statuses?.length) query.status = { $in: filter.statuses };
    if (filter.search) query.orderNumber = { $regex: `^${escapeRegex(filter.search.toUpperCase())}` };
    if (filter.supplierId) query['suppliers.supplierId'] = filter.supplierId;
    if (filter.returnKind) query.returnKind = filter.returnKind;
    if (filter.from || filter.to) {
      query.createdAt = { ...(filter.from ? { $gte: filter.from } : {}), ...(filter.to ? { $lt: filter.to } : {}) };
    }
    const sortSpec = Object.fromEntries([...sort.map((s) => [s.field, s.direction] as const), ['_id', -1] as const]);
    const [rows, total] = await Promise.all([
      this.model.find(query).sort(sortSpec).skip(page.skip).limit(page.limit).lean<Raw[]>(),
      this.model.countDocuments(query),
    ]);
    return { items: rows.map(toDomain), total };
  }

  async update(id: string, guard: OrderGuard, changes: Partial<OrderSnapshot>, entry: TimelineEntry) {
    const filter: QueryFilter<OrderDoc> = { _id: id, version: guard.version, status: guard.status };
    if (guard.preparationNotStarted) filter.preparationStarted = false;
    const set = Object.fromEntries(Object.entries(changes).filter(([, value]) => value !== undefined));
    const raw = await this.model
      .findOneAndUpdate(filter, { $set: set, $inc: { version: 1 }, $push: { timeline: entry } }, { returnDocument: 'after', session: currentSession() })
      .lean<Raw>();
    return raw ? toDomain(raw) : null;
  }

  async findForFinance(range: { from: Date; to: Date }) {
    const window = { $gte: range.from, $lt: range.to };
    const rows = await this.model
      .find({
        $or: [
          { deliveredAt: window },
          { deliveredAt: null, deliveryAttempts: { $elemMatch: { outcome: 'FAILED', voided: false, endedAt: window } } },
        ],
      })
      .lean<Raw[]>();
    return rows.map(toDomain);
  }

  async deliveredBuyerIds(productId: string, customerIds: string[]) {
    if (!customerIds.length) return new Set<string>();
    const ids = await this.model.distinct('customerId', { customerId: { $in: customerIds }, deliveredAt: { $ne: null }, 'items.productId': productId });
    return new Set(ids as string[]);
  }

  async deliveredQuantities(since: Date, limit: number) {
    const rows = await this.model.aggregate<{ _id: string; quantity: number }>([
      { $match: { deliveredAt: { $gte: since } } },
      { $unwind: '$items' },
      { $group: { _id: '$items.productId', quantity: { $sum: '$items.quantity' } } },
      { $sort: { quantity: -1, _id: 1 } },
      { $limit: limit },
    ]);
    return rows.map((r) => ({ productId: String(r._id), quantity: r.quantity }));
  }

  async orderedProductIds(customerId: string) {
    const ids = await this.model.distinct('items.productId', { customerId });
    return (ids as unknown[]).map(String);
  }

  async findWithShipments(filter: { companyId?: string }) {
    const attempt = { outcome: { $in: ['DELIVERED', 'FAILED'] }, voided: { $ne: true }, ...(filter.companyId ? { companyId: filter.companyId } : {}) };
    const rows = await this.model.find({ deliveryAttempts: { $elemMatch: attempt } }).sort({ updatedAt: -1 }).lean<Raw[]>();
    return rows.map(toDomain);
  }

  async findDelivered(filter: { supplierId?: string; companyId?: string }) {
    const query: QueryFilter<OrderDoc> = { deliveredAt: { $ne: null } };
    if (filter.supplierId) query['items.supplierId'] = filter.supplierId;
    if (filter.companyId) query['deliveryAttempts.companyId'] = filter.companyId;
    const rows = await this.model.find(query).sort({ deliveredAt: -1 }).lean<Raw[]>();
    return rows.map(toDomain);
  }

  async findBySupplier(supplierId: string) {
    const rows = await this.model
      .find({ $or: [{ 'suppliers.supplierId': supplierId }, { 'items.supplierId': supplierId }, { 'items.switches.fromSupplierId': supplierId }] })
      .sort({ createdAt: -1 })
      .lean<Raw[]>();
    return rows.map(toDomain);
  }

  async listCreated(range: { from: Date; to: Date }) {
    const rows = await this.model
      .find({ createdAt: { $gte: range.from, $lt: range.to } }, { createdAt: 1, status: 1 })
      .lean<{ createdAt: Date; status: OrderStatus }[]>();
    return rows.map((r) => ({ createdAt: r.createdAt, status: r.status }));
  }

  countByDeliveryCompany(companyId: string) {
    return this.model.countDocuments({ 'deliveryAttempts.companyId': companyId });
  }

  countBySupplier(supplierId: string) {
    return this.model.countDocuments({ $or: [{ 'suppliers.supplierId': supplierId }, { 'items.supplierId': supplierId }] });
  }

  async setNotes(id: string, notes: string) {
    if (!isValidObjectId(id)) return null;
    const raw = await this.model.findByIdAndUpdate(id, { $set: { notes } }, { returnDocument: 'after' }).lean<Raw>();
    return raw ? toDomain(raw) : null;
  }
}

@Injectable()
export class MongoIdempotencyStore extends IdempotencyStore {
  constructor(@InjectModel(IdempotencyDoc.name) private readonly model: Model<IdempotencyDoc>) {
    super();
  }

  async find(customerId: string, key: string): Promise<IdempotencyRecord | null> {
    const raw = await this.model.findOne({ customerId, key }).lean<IdempotencyDoc>();
    return raw ? { requestHash: raw.requestHash, orderId: raw.orderId } : null;
  }

  async save(customerId: string, key: string, record: IdempotencyRecord, expiresAt: Date) {
    await this.model.create([{ customerId, key, ...record, expiresAt }], { session: currentSession() });
  }
}

import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, type Model } from 'mongoose';
import type { PageRequest, SortSpec } from '../../shared/application/pagination.js';
import { escapeRegex } from '../../shared/infrastructure/mongo/escape-regex.js';
import { currentSession } from '../../shared/infrastructure/mongo/mongo-unit-of-work.js';
import { ReviewRepository, type AdminReviewFilter } from '../application/review.repository.js';
import { summarize, type Review } from '../domain/review.js';
import { ReviewDoc, type ReviewDocument } from './review.schema.js';

const toReview = (doc: ReviewDocument): Review => ({
  id: doc.id as string,
  productId: doc.productId,
  customerId: doc.customerId,
  authorName: doc.authorName,
  rating: doc.rating,
  comment: doc.comment,
  hidden: doc.hidden,
  hiddenReason: doc.hiddenReason ?? undefined,
  hiddenAt: doc.hiddenAt ?? undefined,
  editedAt: doc.editedAt ?? undefined,
  createdAt: doc.createdAt,
  updatedAt: doc.updatedAt,
});

const sortOf = (sort: SortSpec[]) => Object.fromEntries([...sort.map((s) => [s.field, s.direction] as const), ['_id', -1] as const]);

@Injectable()
export class MongoReviewRepository extends ReviewRepository {
  constructor(@InjectModel(ReviewDoc.name) private readonly model: Model<ReviewDoc>) {
    super();
  }

  async upsert(input: { productId: string; customerId: string; authorName: string; rating: number; comment: string }, now: Date) {
    const { productId, customerId, ...fields } = input;
    const session = currentSession();
    const existing = await this.model.findOne({ productId, customerId }, null, { session });
    if (existing) {
      const changed = existing.rating !== fields.rating || existing.comment !== fields.comment;
      const doc = await this.model.findOneAndUpdate(
        { _id: existing._id },
        { $set: { ...fields, ...(changed ? { editedAt: now } : {}) } },
        { returnDocument: 'after', session },
      );
      return { review: toReview(doc!), created: false };
    }
    const [doc] = await this.model.create([{ productId, customerId, ...fields }], { session });
    return { review: toReview(doc!), created: true };
  }

  async findById(id: string) {
    if (!isValidObjectId(id)) return null;
    const doc = await this.model.findById(id);
    return doc ? toReview(doc) : null;
  }

  async findMine(customerId: string, productId: string) {
    const doc = await this.model.findOne({ customerId, productId });
    return doc ? toReview(doc) : null;
  }

  async listMine(customerId: string, page: PageRequest) {
    const [docs, total] = await Promise.all([
      this.model.find({ customerId }).sort({ createdAt: -1, _id: -1 }).skip(page.skip).limit(page.limit),
      this.model.countDocuments({ customerId }),
    ]);
    return { items: docs.map(toReview), total };
  }

  async listVisible(productId: string, filter: { rating?: number }, page: PageRequest, sort: SortSpec[]) {
    const query = { productId, hidden: false, ...(filter.rating ? { rating: filter.rating } : {}) };
    const [docs, total] = await Promise.all([
      this.model.find(query).sort(sortOf(sort)).skip(page.skip).limit(page.limit),
      this.model.countDocuments(query),
    ]);
    return { items: docs.map(toReview), total };
  }

  async listAdmin(filter: AdminReviewFilter, page: PageRequest, sort: SortSpec[]) {
    const query: Record<string, unknown> = {};
    if (filter.productId) query.productId = filter.productId;
    if (filter.customerId) query.customerId = filter.customerId;
    if (filter.rating) query.rating = filter.rating;
    if (filter.hidden !== undefined) query.hidden = filter.hidden;
    if (filter.search) query.$or = [{ comment: new RegExp(escapeRegex(filter.search), 'i') }, { authorName: new RegExp(escapeRegex(filter.search), 'i') }];
    const [docs, total] = await Promise.all([
      this.model.find(query).sort(sortOf(sort)).skip(page.skip).limit(page.limit),
      this.model.countDocuments(query),
    ]);
    return { items: docs.map(toReview), total };
  }

  async setHidden(id: string, hidden: boolean, reason: string | undefined, now: Date) {
    if (!isValidObjectId(id)) return null;
    const update = hidden ? { $set: { hidden: true, hiddenAt: now, ...(reason ? { hiddenReason: reason } : {}) } } : { $set: { hidden: false }, $unset: { hiddenAt: '', hiddenReason: '' } };
    const doc = await this.model.findByIdAndUpdate(id, update, { returnDocument: 'after', session: currentSession() });
    return doc ? toReview(doc) : null;
  }

  async summary(productId: string) {
    const rows = await this.model.aggregate<{ _id: number; count: number }>(
      [{ $match: { productId, hidden: false } }, { $group: { _id: '$rating', count: { $sum: 1 } } }],
      { session: currentSession() },
    );
    return summarize(Object.fromEntries(rows.map((r) => [r._id, r.count])));
  }
}

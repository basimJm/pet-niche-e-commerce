import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Types, type Model } from 'mongoose';
import { SearchHistoryRepository, type RecentSearch } from '../application/search-history.repository.js';
import { RecentSearchDoc, SearchTermDoc } from './search-history.schema.js';

@Injectable()
export class MongoSearchHistoryRepository extends SearchHistoryRepository {
  constructor(
    @InjectModel(SearchTermDoc.name) private readonly terms: Model<SearchTermDoc>,
    @InjectModel(RecentSearchDoc.name) private readonly recent: Model<RecentSearchDoc>,
  ) {
    super();
  }

  async incrementTerm(term: string, now: Date) {
    const day = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    await this.terms.updateOne({ term, day }, { $inc: { count: 1 } }, { upsert: true });
  }

  async popularTerms(limit: number, since: Date) {
    const rows = await this.terms.aggregate<{ _id: string; count: number }>([
      { $match: { day: { $gte: since } } },
      { $group: { _id: '$term', count: { $sum: '$count' }, last: { $max: '$day' } } },
      { $sort: { count: -1, last: -1, _id: 1 } },
      { $limit: limit },
    ]);
    return rows.map((r) => ({ term: r._id, count: r.count }));
  }

  async saveRecent(customerId: string, term: string, display: string, keep: number) {
    const owner = new Types.ObjectId(customerId);
    await this.recent.updateOne(
      { customerId: owner, term },
      { $set: { query: display, searchedAt: new Date() } },
      { upsert: true },
    );
    const stale = await this.recent.find({ customerId: owner }, { _id: 1 }).sort({ searchedAt: -1 }).skip(keep).lean();
    if (stale.length) await this.recent.deleteMany({ _id: { $in: stale.map((s) => s._id) } });
  }

  async listRecent(customerId: string, limit: number): Promise<RecentSearch[]> {
    const rows = await this.recent.find({ customerId: new Types.ObjectId(customerId) }).sort({ searchedAt: -1 }).limit(limit).lean();
    return rows.map((r) => ({ id: r._id.toString(), query: r.query, searchedAt: r.searchedAt }));
  }

  async deleteRecent(customerId: string, id: string) {
    if (!isValidObjectId(id)) return false;
    const result = await this.recent.deleteOne({ _id: new Types.ObjectId(id), customerId: new Types.ObjectId(customerId) });
    return result.deletedCount > 0;
  }

  async clearRecent(customerId: string) {
    await this.recent.deleteMany({ customerId: new Types.ObjectId(customerId) });
  }
}

import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Types, type Model } from 'mongoose';
import { WishlistRepository } from '../application/wishlist.repository.js';
import { WishlistItemDoc } from './wishlist.schema.js';

const oid = (id: string) => new Types.ObjectId(id);

@Injectable()
export class MongoWishlistRepository extends WishlistRepository {
  constructor(@InjectModel(WishlistItemDoc.name) private readonly model: Model<WishlistItemDoc>) {
    super();
  }

  async add(customerId: string, productId: string) {
    await this.model.updateOne({ customerId: oid(customerId), productId: oid(productId) }, { $setOnInsert: { addedAt: new Date() } }, { upsert: true });
  }

  async remove(customerId: string, productId: string) {
    if (!isValidObjectId(productId)) return false;
    return (await this.model.deleteOne({ customerId: oid(customerId), productId: oid(productId) })).deletedCount > 0;
  }

  async list(customerId: string, skip: number, limit: number) {
    const filter = { customerId: oid(customerId) };
    const [rows, total] = await Promise.all([
      this.model.find(filter).sort({ addedAt: -1, _id: -1 }).skip(skip).limit(limit).lean<{ productId: Types.ObjectId }[]>(),
      this.model.countDocuments(filter),
    ]);
    return { ids: rows.map((r) => r.productId.toString()), total };
  }

  async allProductIds(customerId: string) {
    const rows = await this.model.find({ customerId: oid(customerId) }, { productId: 1 }).lean<{ productId: Types.ObjectId }[]>();
    return rows.map((r) => r.productId.toString());
  }
}

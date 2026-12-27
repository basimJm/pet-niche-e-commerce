import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type Model } from 'mongoose';
import { currentSession } from '../../shared/infrastructure/mongo/mongo-unit-of-work.js';
import { CartRepository } from '../application/cart.repository.js';
import type { Cart } from '../domain/cart.js';
import { CartDoc } from './cart.schema.js';

const oid = (id: string) => new Types.ObjectId(id);
const isDuplicate = (error: unknown) => (error as { code?: number }).code === 11000;

@Injectable()
export class MongoCartRepository extends CartRepository {
  constructor(@InjectModel(CartDoc.name) private readonly model: Model<CartDoc>) {
    super();
  }

  async find(customerId: string): Promise<Cart> {
    const raw = await this.model.findOne({ customerId: oid(customerId) }).session(currentSession() ?? null).lean<CartDoc>();
    return {
      customerId,
      updatedAt: raw?.updatedAt ?? null,
      items: (raw?.items ?? []).map((i) => ({
        productId: i.productId.toString(),
        variantId: i.variantId.toString(),
        quantity: i.quantity,
        addedAt: i.addedAt,
      })),
    };
  }

  async setItem(customerId: string, productId: string, variantId: string, quantity: number) {
    const owner = oid(customerId);
    const session = currentSession();
    const updated = await this.model.updateOne(
      { customerId: owner, 'items.variantId': oid(variantId) },
      { $set: { 'items.$.quantity': quantity } },
      { session },
    );
    if (updated.matchedCount) return;
    const item = { productId: oid(productId), variantId: oid(variantId), quantity, addedAt: new Date() };
    try {
      await this.model.updateOne(
        { customerId: owner, 'items.variantId': { $ne: oid(variantId) } },
        { $push: { items: item } },
        { upsert: true, session },
      );
    } catch (error) {
      // A parallel request created the cart or the line first: set the quantity on it instead.
      if (!isDuplicate(error)) throw error;
      await this.model.updateOne({ customerId: owner, 'items.variantId': oid(variantId) }, { $set: { 'items.$.quantity': quantity } }, { session });
    }
  }

  async removeItem(customerId: string, variantId: string) {
    const result = await this.model.updateOne(
      { customerId: oid(customerId), 'items.variantId': oid(variantId) },
      { $pull: { items: { variantId: oid(variantId) } } },
      { session: currentSession() },
    );
    return result.modifiedCount > 0;
  }

  async removeItems(customerId: string, variantIds: string[]) {
    await this.model.updateOne(
      { customerId: oid(customerId) },
      { $pull: { items: { variantId: { $in: variantIds.map(oid) } } } },
      { session: currentSession() },
    );
  }

  async clear(customerId: string) {
    await this.model.updateOne({ customerId: oid(customerId) }, { $set: { items: [] } }, { session: currentSession() });
  }
}

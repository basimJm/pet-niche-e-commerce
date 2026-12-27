import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types } from 'mongoose';

@Schema({ collection: 'wishlist_items', timestamps: { createdAt: 'addedAt', updatedAt: false } })
export class WishlistItemDoc {
  @Prop({ type: Types.ObjectId, required: true }) customerId!: Types.ObjectId;
  @Prop({ type: Types.ObjectId, required: true }) productId!: Types.ObjectId;
  addedAt!: Date;
}
export const WishlistItemSchema = SchemaFactory.createForClass(WishlistItemDoc);
WishlistItemSchema.index({ customerId: 1, productId: 1 }, { unique: true });
WishlistItemSchema.index({ customerId: 1, addedAt: -1 });

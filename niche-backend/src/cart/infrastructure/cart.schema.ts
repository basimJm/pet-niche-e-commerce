import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types } from 'mongoose';

@Schema({ _id: false })
class CartItemDoc {
  @Prop({ type: Types.ObjectId, required: true }) productId!: Types.ObjectId;
  @Prop({ type: Types.ObjectId, required: true }) variantId!: Types.ObjectId;
  @Prop({ type: Number, required: true, min: 1 }) quantity!: number;
  @Prop({ type: Date, required: true }) addedAt!: Date;
}
const CartItemSchema = SchemaFactory.createForClass(CartItemDoc);

@Schema({ collection: 'carts', timestamps: { createdAt: false, updatedAt: true } })
export class CartDoc {
  @Prop({ type: Types.ObjectId, required: true, unique: true }) customerId!: Types.ObjectId;
  @Prop({ type: [CartItemSchema], default: [] }) items!: CartItemDoc[];
  updatedAt!: Date;
}
export const CartSchema = SchemaFactory.createForClass(CartDoc);

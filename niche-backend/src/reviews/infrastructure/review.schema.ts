import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { HydratedDocument } from 'mongoose';

@Schema({ collection: 'reviews', timestamps: true })
export class ReviewDoc {
  @Prop({ type: String, required: true }) productId!: string;
  @Prop({ type: String, required: true }) customerId!: string;
  @Prop({ type: String, required: true }) authorName!: string;
  @Prop({ type: Number, required: true, min: 1, max: 5 }) rating!: number;
  @Prop({ type: String, default: '' }) comment!: string;
  @Prop({ type: Boolean, default: false }) hidden!: boolean;
  @Prop({ type: String }) hiddenReason?: string;
  @Prop({ type: Date }) hiddenAt?: Date;
  @Prop({ type: Date }) editedAt?: Date;
  createdAt!: Date;
  updatedAt!: Date;
}
export type ReviewDocument = HydratedDocument<ReviewDoc>;
export const ReviewSchema = SchemaFactory.createForClass(ReviewDoc);
// One review per user per product.
ReviewSchema.index({ productId: 1, customerId: 1 }, { unique: true });
ReviewSchema.index({ productId: 1, hidden: 1, createdAt: -1 });
ReviewSchema.index({ hidden: 1, createdAt: -1 });
ReviewSchema.index({ customerId: 1, createdAt: -1 });

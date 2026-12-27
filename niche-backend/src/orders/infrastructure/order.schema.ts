import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

/**
 * Orders are self-contained documents: items, suppliers, delivery attempts, refunds and the timeline
 * are stored inside, so every change is one atomic write. Ids inside them are hex strings.
 */
@Schema({ collection: 'orders', timestamps: true })
export class OrderDoc {
  @Prop({ type: String, required: true, unique: true }) orderNumber!: string;
  @Prop({ type: String, required: true, index: true }) customerId!: string;
  @Prop({ type: String, required: true, index: true }) status!: string;
  @Prop({ type: Number, required: true }) customerRank!: number;
  @Prop({ type: Boolean, required: true }) preparationStarted!: boolean;
  @Prop({ type: Number, required: true }) version!: number;
  @Prop({ type: [Object], default: [] }) items!: Record<string, unknown>[];
  @Prop({ type: [Object], default: [] }) suppliers!: Record<string, unknown>[];
  @Prop({ type: Object, required: true }) address!: Record<string, unknown>;
  @Prop({ type: String, required: true }) source!: string;
  @Prop({ type: Number, required: true }) grossAmount!: number;
  @Prop({ type: Number, required: true }) discountAmount!: number;
  @Prop({ type: Number, required: true }) subtotal!: number;
  @Prop({ type: Number, required: true }) deliveryFee!: number;
  @Prop({ type: Number, required: true }) total!: number;
  @Prop({ type: String, default: '' }) notes!: string;
  @Prop({ type: [Object], default: [] }) deliveryAttempts!: Record<string, unknown>[];
  @Prop({ type: [Object], default: [] }) refunds!: Record<string, unknown>[];
  @Prop({ type: String, default: null }) returnKind!: string | null;
  @Prop({ type: Boolean, default: false }) refundedReturnUsed!: boolean;
  @Prop({ type: Date, default: null }) deliveredAt!: Date | null;
  @Prop({ type: [Object], default: [] }) timeline!: Record<string, unknown>[];
  createdAt!: Date;
  updatedAt!: Date;
}
export const OrderSchema = SchemaFactory.createForClass(OrderDoc);
OrderSchema.index({ customerId: 1, createdAt: -1 });
OrderSchema.index({ createdAt: -1 });
OrderSchema.index({ 'suppliers.supplierId': 1 });
OrderSchema.index({ returnKind: 1 });
OrderSchema.index({ deliveredAt: 1 });
OrderSchema.index({ 'items.supplierId': 1 });
OrderSchema.index({ 'deliveryAttempts.companyId': 1 });

@Schema({ collection: 'idempotency_keys' })
export class IdempotencyDoc {
  @Prop({ type: String, required: true }) customerId!: string;
  @Prop({ type: String, required: true }) key!: string;
  @Prop({ type: String, required: true }) requestHash!: string;
  @Prop({ type: String, required: true }) orderId!: string;
  @Prop({ type: Date, required: true }) expiresAt!: Date;
}
export const IdempotencySchema = SchemaFactory.createForClass(IdempotencyDoc);
IdempotencySchema.index({ customerId: 1, key: 1 }, { unique: true });
IdempotencySchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

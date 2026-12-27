import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ collection: 'supplier_payments', timestamps: false })
export class SupplierPaymentDoc {
  @Prop({ type: String, required: true }) orderId!: string;
  @Prop({ type: String, required: true }) supplierId!: string;
  @Prop({ type: Number, required: true, min: 0 }) amount!: number;
  @Prop({ type: Date, required: true }) paidAt!: Date;
  @Prop({ type: String, required: true }) adminId!: string;
  @Prop({ type: String }) reference?: string;
  @Prop({ type: String }) note?: string;
}
export const SupplierPaymentSchema = SchemaFactory.createForClass(SupplierPaymentDoc);
SupplierPaymentSchema.index({ orderId: 1, supplierId: 1 }, { unique: true });
SupplierPaymentSchema.index({ supplierId: 1, paidAt: -1 });
SupplierPaymentSchema.index({ paidAt: -1 });

@Schema({ collection: 'delivery_settlements', timestamps: false })
export class DeliverySettlementDoc {
  @Prop({ type: String, required: true }) orderId!: string;
  @Prop({ type: String, required: true }) attemptId!: string;
  @Prop({ type: String, required: true }) companyId!: string;
  @Prop({ type: String, enum: ['RECEIVE', 'PAY'], default: 'RECEIVE' }) direction!: 'RECEIVE' | 'PAY';
  @Prop({ type: Number, required: true, min: 0 }) amount!: number;
  @Prop({ type: String }) netGroupId?: string;
  @Prop({ type: Date, required: true }) receivedAt!: Date;
  @Prop({ type: String, required: true }) adminId!: string;
  @Prop({ type: String }) note?: string;
}
export const DeliverySettlementSchema = SchemaFactory.createForClass(DeliverySettlementDoc);
DeliverySettlementSchema.index({ orderId: 1, attemptId: 1 }, { unique: true });
DeliverySettlementSchema.index({ companyId: 1, receivedAt: -1 });
DeliverySettlementSchema.index({ receivedAt: -1 });

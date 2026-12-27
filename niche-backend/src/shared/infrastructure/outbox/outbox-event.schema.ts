import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongooseSchema } from 'mongoose';

export const OUTBOX_STATUSES = ['pending', 'dispatching', 'dispatched', 'processed', 'failed'] as const;
export type OutboxStatus = (typeof OUTBOX_STATUSES)[number];

@Schema({ collection: 'outbox_events', timestamps: { createdAt: true, updatedAt: false } })
export class OutboxEventDoc {
  @Prop({ type: String, required: true }) type!: string;
  @Prop({ type: String, required: true }) aggregateId!: string;
  @Prop({ type: MongooseSchema.Types.Mixed, default: {} }) payload!: Record<string, unknown>;
  @Prop({ type: String, enum: OUTBOX_STATUSES, default: 'pending' }) status!: OutboxStatus;
  @Prop({ type: Number, default: 0 }) attempts!: number;
  @Prop({ type: Date, required: true }) nextAttemptAt!: Date;
  @Prop({ type: Date, required: true }) statusChangedAt!: Date;
  @Prop({ type: String, default: null }) claimToken!: string | null;
  @Prop({ type: String, default: null }) lastError!: string | null;
  createdAt!: Date;
}
export const OutboxEventSchema = SchemaFactory.createForClass(OutboxEventDoc);
OutboxEventSchema.index({ status: 1, nextAttemptAt: 1, createdAt: 1 });
OutboxEventSchema.index({ status: 1, statusChangedAt: 1 });
OutboxEventSchema.index({ type: 1, createdAt: 1 });
OutboxEventSchema.index({ claimToken: 1 }, { sparse: true });

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ collection: 'notification_broadcasts', timestamps: true })
export class BroadcastDoc {
  @Prop({ type: Object, required: true }) title!: { ar: string; en: string };
  @Prop({ type: Object, required: true }) body!: { ar: string; en: string };
  @Prop({ type: Object, default: {} }) data!: Record<string, string>;
  @Prop({ type: String, required: true }) createdBy!: string;
  /** Recipients created so far; equals the audience once delivery has finished. */
  @Prop({ type: Number, default: 0 }) delivered!: number;
  @Prop({ type: String, enum: ['pending', 'sending', 'sent'], default: 'pending' }) status!: 'pending' | 'sending' | 'sent';
  @Prop({ type: Date, default: null }) completedAt!: Date | null;
  createdAt!: Date;
}
export const BroadcastSchema = SchemaFactory.createForClass(BroadcastDoc);
BroadcastSchema.index({ createdAt: -1 });

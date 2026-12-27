import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ collection: 'notifications', timestamps: true })
export class NotificationDoc {
  @Prop({ type: String, required: true, index: true }) customerId!: string;
  @Prop({ type: String, required: true }) type!: string;
  @Prop({ type: Object, required: true }) title!: { ar: string; en: string };
  @Prop({ type: Object, required: true }) body!: { ar: string; en: string };
  @Prop({ type: Object, default: {} }) data!: Record<string, string>;
  /** Unique per origin, so a retried job never creates the same notification twice. */
  @Prop({ type: String, required: true }) sourceKey!: string;
  @Prop({ type: Boolean, default: false }) retracted!: boolean;
  @Prop({ type: Date, default: null }) readAt!: Date | null;
}
export const NotificationSchema = SchemaFactory.createForClass(NotificationDoc);
NotificationSchema.index({ sourceKey: 1 }, { unique: true });
NotificationSchema.index({ customerId: 1, createdAt: -1 });

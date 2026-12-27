import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { HydratedDocument } from 'mongoose';
import { LocalizedTextDoc, LocalizedTextSchema } from '../../locations/infrastructure/location.schema.js';

@Schema({ collection: 'banners', timestamps: true })
export class BannerDoc {
  @Prop({ type: LocalizedTextSchema, required: true }) title!: LocalizedTextDoc;
  @Prop({ type: LocalizedTextSchema, default: null }) subtitle!: LocalizedTextDoc | null;
  @Prop({ type: String, required: true }) imageId!: string;
  @Prop({ type: LocalizedTextSchema, default: null }) ctaLabel!: LocalizedTextDoc | null;
  @Prop({ type: String, default: null }) ctaLink!: string | null;
  @Prop({ type: Number, default: 0 }) sortOrder!: number;
  @Prop({ type: Boolean, default: true }) isActive!: boolean;
  createdAt!: Date;
  updatedAt!: Date;
}
export type BannerDocument = HydratedDocument<BannerDoc>;
export const BannerSchema = SchemaFactory.createForClass(BannerDoc);
BannerSchema.index({ isActive: 1, sortOrder: 1 });

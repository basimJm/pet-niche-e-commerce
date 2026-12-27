import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { HydratedDocument } from 'mongoose';

@Schema({ _id: false })
class OwnerDoc {
  @Prop({ type: String, required: true, enum: ['product', 'category', 'banner'] }) type!: 'product' | 'category' | 'banner';
  @Prop({ required: true }) id!: string;
}

@Schema({ collection: 'media', timestamps: true })
export class MediaDoc {
  @Prop({ type: String, required: true, enum: ['image', 'video'], index: true }) kind!: 'image' | 'video';
  @Prop({ required: true }) mimeType!: string;
  @Prop({ required: true }) sizeBytes!: number;
  @Prop() width?: number;
  @Prop() height?: number;
  @Prop({ type: Object, required: true }) files!: Record<string, { key: string; bytes: number }>;
  @Prop({ type: OwnerDoc, default: null }) owner?: OwnerDoc | null;
  @Prop({ type: Date, default: () => new Date() }) unownedSince?: Date | null;
  createdAt!: Date;
  updatedAt!: Date;
}

export type MediaDocument = HydratedDocument<MediaDoc>;
export const MediaSchema = SchemaFactory.createForClass(MediaDoc);
MediaSchema.index({ owner: 1, unownedSince: 1 });

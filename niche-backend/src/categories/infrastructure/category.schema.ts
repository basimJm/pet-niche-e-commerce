import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { HydratedDocument } from 'mongoose';
import { LocalizedTextDoc, LocalizedTextSchema } from '../../locations/infrastructure/location.schema.js';

@Schema({ collection: 'categories', timestamps: true })
export class CategoryDoc {
  @Prop({ type: LocalizedTextSchema, required: true }) name!: LocalizedTextDoc;
  @Prop({ type: LocalizedTextSchema, required: true }) description!: LocalizedTextDoc;
  @Prop({ required: true, unique: true }) slug!: string;
  @Prop({ type: String, default: null }) imageId?: string | null;
  @Prop({ default: 0 }) sortOrder!: number;
  @Prop({ default: true, index: true }) isActive!: boolean;
  createdAt!: Date;
  updatedAt!: Date;
}

export type CategoryDocument = HydratedDocument<CategoryDoc>;
export const CategorySchema = SchemaFactory.createForClass(CategoryDoc);

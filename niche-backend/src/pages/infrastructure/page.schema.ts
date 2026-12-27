import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { HydratedDocument } from 'mongoose';
import { LocalizedTextDoc, LocalizedTextSchema } from '../../locations/infrastructure/location.schema.js';

@Schema({ collection: 'pages', timestamps: true })
export class PageDoc {
  @Prop({ type: String, required: true, unique: true }) slug!: string;
  @Prop({ type: LocalizedTextSchema, required: true }) title!: LocalizedTextDoc;
  @Prop({ type: LocalizedTextSchema, required: true }) content!: LocalizedTextDoc;
  @Prop({ type: Boolean, default: false }) isPublished!: boolean;
  createdAt!: Date;
  updatedAt!: Date;
}
export type PageDocument = HydratedDocument<PageDoc>;
export const PageSchema = SchemaFactory.createForClass(PageDoc);

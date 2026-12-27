import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { HydratedDocument } from 'mongoose';

@Schema({ collection: 'suppliers', timestamps: true })
export class SupplierDoc {
  @Prop({ required: true, trim: true }) name!: string;
  @Prop({ trim: true }) company?: string;
  @Prop({ trim: true }) contactPerson?: string;
  @Prop({ trim: true }) phone?: string;
  @Prop({ trim: true }) whatsapp?: string;
  @Prop({ trim: true, lowercase: true }) email?: string;
  @Prop({ trim: true }) address?: string;
  @Prop({ default: true, index: true }) isActive!: boolean;
  @Prop({ default: '' }) notes!: string;
  createdAt!: Date;
}
export type SupplierDocument = HydratedDocument<SupplierDoc>;
export const SupplierSchema = SchemaFactory.createForClass(SupplierDoc);
SupplierSchema.index({ name: 1 });

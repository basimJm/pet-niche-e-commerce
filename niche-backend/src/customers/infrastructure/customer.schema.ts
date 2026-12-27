import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { HydratedDocument } from 'mongoose';

@Schema({ collection: 'customers', timestamps: true })
export class CustomerDoc {
  @Prop({ required: true, unique: true }) phone!: string;
  @Prop({ required: true, trim: true }) firstName!: string;
  @Prop({ required: true, trim: true }) lastName!: string;
  @Prop({ required: true, enum: ['active', 'blocked'], default: 'active', index: true })
  status!: 'active' | 'blocked';
  @Prop() blockedAt?: Date;
  @Prop() blockReason?: string;
  @Prop({ default: '' }) notes!: string;
  @Prop({ type: [String], default: [], index: true }) tags!: string[];
  @Prop() lastLoginAt?: Date;
  createdAt!: Date;
  updatedAt!: Date;
}

export type CustomerDocument = HydratedDocument<CustomerDoc>;
export const CustomerSchema = SchemaFactory.createForClass(CustomerDoc);
CustomerSchema.index({ createdAt: -1 });

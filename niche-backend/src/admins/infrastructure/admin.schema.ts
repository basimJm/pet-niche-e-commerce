import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { HydratedDocument } from 'mongoose';

@Schema({ collection: 'admins', timestamps: true })
export class AdminDoc {
  @Prop({ required: true, unique: true, lowercase: true, trim: true }) email!: string;
  @Prop({ required: true, trim: true }) name!: string;
  @Prop({ required: true, enum: ['owner'], default: 'owner' }) role!: 'owner';
  @Prop({ required: true, enum: ['active', 'disabled'], default: 'active' })
  status!: 'active' | 'disabled';
  @Prop({ required: true, select: false }) passwordHash!: string;
  @Prop() lastLoginAt?: Date;
  createdAt!: Date;
}

export type AdminDocument = HydratedDocument<AdminDoc>;
export const AdminSchema = SchemaFactory.createForClass(AdminDoc);

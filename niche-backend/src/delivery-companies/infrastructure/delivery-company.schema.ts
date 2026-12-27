import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types, type HydratedDocument } from 'mongoose';

@Schema({ _id: false })
export class ZoneCostDoc {
  @Prop({ type: Types.ObjectId, required: true }) areaId!: Types.ObjectId;
  @Prop({ required: true, min: 0 }) cost!: number;
}
const ZoneCostSchema = SchemaFactory.createForClass(ZoneCostDoc);

@Schema({ collection: 'delivery_companies', timestamps: true })
export class DeliveryCompanyDoc {
  @Prop({ required: true, trim: true }) name!: string;
  @Prop({ trim: true }) contactPerson?: string;
  @Prop({ trim: true }) phone?: string;
  @Prop({ trim: true, lowercase: true }) email?: string;
  @Prop({ default: true, index: true }) isActive!: boolean;
  @Prop({ default: '' }) notes!: string;
  @Prop({ type: [ZoneCostSchema], default: [] }) zoneCosts!: ZoneCostDoc[];
  createdAt!: Date;
}
export type DeliveryCompanyDocument = HydratedDocument<DeliveryCompanyDoc>;
export const DeliveryCompanySchema = SchemaFactory.createForClass(DeliveryCompanyDoc);
DeliveryCompanySchema.index({ name: 1 });

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types, type HydratedDocument } from 'mongoose';

@Schema({ _id: false })
export class LocalizedTextDoc {
  @Prop({ required: true, trim: true }) ar!: string;
  @Prop({ required: true, trim: true }) en!: string;
}
export const LocalizedTextSchema = SchemaFactory.createForClass(LocalizedTextDoc);

@Schema({ collection: 'cities', timestamps: true })
export class CityDoc {
  @Prop({ type: LocalizedTextSchema, required: true }) name!: LocalizedTextDoc;
  @Prop({ default: 0 }) sortOrder!: number;
  @Prop({ default: true, index: true }) isActive!: boolean;
  createdAt!: Date;
}
export type CityDocument = HydratedDocument<CityDoc>;
export const CitySchema = SchemaFactory.createForClass(CityDoc);

@Schema({ collection: 'areas', timestamps: true })
export class AreaDoc {
  @Prop({ type: Types.ObjectId, required: true, index: true }) cityId!: Types.ObjectId;
  @Prop({ type: LocalizedTextSchema, required: true }) name!: LocalizedTextDoc;
  @Prop({ required: true, min: 0 }) deliveryFee!: number;
  @Prop({ default: true, index: true }) isActive!: boolean;
  createdAt!: Date;
}
export type AreaDocument = HydratedDocument<AreaDoc>;
export const AreaSchema = SchemaFactory.createForClass(AreaDoc);

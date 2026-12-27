import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ collection: 'settings', timestamps: { createdAt: false, updatedAt: true } })
export class SettingDoc {
  @Prop({ type: String, required: true, unique: true }) key!: string;
  @Prop({ type: Number, required: true }) value!: number;
  @Prop({ type: String, required: true }) updatedBy!: string;
  updatedAt!: Date;
}
export const SettingSchema = SchemaFactory.createForClass(SettingDoc);

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types, type HydratedDocument } from 'mongoose';

@Schema({ collection: 'addresses', timestamps: true })
export class AddressDoc {
  @Prop({ type: Types.ObjectId, required: true, index: true }) customerId!: Types.ObjectId;
  @Prop() label?: string;
  @Prop({ required: true }) recipientName!: string;
  @Prop({ required: true }) phone!: string;
  @Prop({ required: true }) countryCode!: string;
  @Prop({ type: Types.ObjectId, required: true }) cityId!: Types.ObjectId;
  @Prop({ type: Types.ObjectId, required: true }) areaId!: Types.ObjectId;
  @Prop({ required: true }) street!: string;
  @Prop() building?: string;
  @Prop() apartment?: string;
  @Prop() deliveryNotes?: string;
  @Prop({ default: false }) isDefault!: boolean;
  createdAt!: Date;
  updatedAt!: Date;
}

export type AddressDocument = HydratedDocument<AddressDoc>;
export const AddressSchema = SchemaFactory.createForClass(AddressDoc);
// At most one default address per customer, enforced by the database.
AddressSchema.index(
  { customerId: 1 },
  { unique: true, partialFilterExpression: { isDefault: true }, name: 'one_default_per_customer' },
);

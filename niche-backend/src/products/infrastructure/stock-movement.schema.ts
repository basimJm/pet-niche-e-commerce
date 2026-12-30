import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ _id: false })
class ActorDoc {
  @Prop({ required: true }) type!: string;
  @Prop() id?: string;
}
const ActorSchema = SchemaFactory.createForClass(ActorDoc);

@Schema({ collection: 'stock_movements', timestamps: false })
export class StockMovementDoc {
  @Prop({ required: true }) type!: string;
  @Prop({ required: true, index: true }) productId!: string;
  @Prop({ required: true, index: true }) variantId!: string;
  @Prop({ index: true }) orderId?: string;
  @Prop() itemId?: string;
  @Prop({ required: true }) quantity!: number;
  @Prop({ required: true }) availableDelta!: number;
  @Prop({ required: true }) reservedDelta!: number;
  @Prop({ required: true }) availableBefore!: number;
  @Prop({ required: true }) availableAfter!: number;
  @Prop({ required: true }) reservedBefore!: number;
  @Prop({ required: true }) reservedAfter!: number;
  @Prop({ type: ActorSchema, required: true }) actor!: ActorDoc;
  @Prop() reason?: string;
  @Prop({ required: true }) at!: Date;
}
export const StockMovementSchema = SchemaFactory.createForClass(StockMovementDoc);
StockMovementSchema.index({ variantId: 1, at: -1 });

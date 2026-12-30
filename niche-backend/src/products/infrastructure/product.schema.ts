import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types, type HydratedDocument } from 'mongoose';
import { LocalizedTextDoc, LocalizedTextSchema } from '../../locations/infrastructure/location.schema.js';
import { PRODUCT_STATUSES, type ProductStatus } from '../domain/product.js';

@Schema({ _id: false })
class DiscountDoc {
  @Prop({ type: String, required: true, enum: ['percentage', 'fixed'] }) type!: 'percentage' | 'fixed';
  @Prop({ required: true }) value!: number;
  @Prop({ type: Date, default: null }) startsAt?: Date | null;
  @Prop({ type: Date, default: null }) endsAt?: Date | null;
}
const DiscountSchema = SchemaFactory.createForClass(DiscountDoc);

@Schema({ _id: false })
class ColorDoc {
  @Prop({ type: LocalizedTextSchema, required: true }) name!: LocalizedTextDoc;
  @Prop() hex?: string;
}
const ColorSchema = SchemaFactory.createForClass(ColorDoc);

@Schema()
export class VariantDoc {
  _id!: Types.ObjectId;
  @Prop() sku?: string;
  @Prop({ type: ColorSchema }) color?: ColorDoc;
  @Prop() size?: string;
  @Prop({ required: true, min: 0, default: 0 }) quantity!: number;
  @Prop({ required: true, min: 0, default: 0 }) reserved!: number;
  @Prop({ type: [String], default: [] }) imageIds!: string[];
}
const VariantSchema = SchemaFactory.createForClass(VariantDoc);

@Schema({ _id: false })
class SeoDoc {
  @Prop({ type: LocalizedTextSchema, required: true }) title!: LocalizedTextDoc;
  @Prop({ type: LocalizedTextSchema, required: true }) description!: LocalizedTextDoc;
  @Prop({ type: { ar: [String], en: [String] }, _id: false, default: { ar: [], en: [] } })
  keywords!: { ar: string[]; en: string[] };
}
const SeoSchema = SchemaFactory.createForClass(SeoDoc);

@Schema({ collection: 'products', timestamps: true })
export class ProductDoc {
  @Prop({ type: LocalizedTextSchema, required: true }) name!: LocalizedTextDoc;
  @Prop({ type: LocalizedTextSchema, required: true }) description!: LocalizedTextDoc;
  @Prop({ required: true, unique: true }) slug!: string;
  @Prop({ type: Types.ObjectId, required: true, index: true }) categoryId!: Types.ObjectId;
  @Prop({ type: Types.ObjectId, index: true, default: null }) supplierId?: Types.ObjectId | null;
  @Prop({ type: String, required: true, enum: PRODUCT_STATUSES, default: 'draft', index: true }) status!: ProductStatus;
  @Prop({ required: true, min: 0 }) price!: number;
  @Prop({ required: true, min: 0 }) supplierCost!: number;
  @Prop({ type: DiscountSchema, default: null }) discount?: DiscountDoc | null;
  @Prop({ default: false, index: true }) isRecommended!: boolean;
  /** Maintained by the reviews module; used by search ranking. */
  @Prop({ type: Number, default: 0, min: 0, max: 5 }) ratingAverage!: number;
  @Prop({ type: Number, default: 0, min: 0 }) ratingCount!: number;
  @Prop({ type: SeoSchema, required: true }) seo!: SeoDoc;
  @Prop({ type: [String], default: [] }) mediaIds!: string[];
  @Prop({ type: String, default: null }) videoId?: string | null;
  @Prop({ type: [VariantSchema], default: [] }) variants!: VariantDoc[];
  createdAt!: Date;
  updatedAt!: Date;
}

export type ProductDocument = HydratedDocument<ProductDoc>;
export const ProductSchema = SchemaFactory.createForClass(ProductDoc);
ProductSchema.index({ createdAt: -1 });
ProductSchema.index({ categoryId: 1, status: 1, createdAt: -1 });

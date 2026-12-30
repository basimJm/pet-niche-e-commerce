import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Types, type Model, type PipelineStage } from 'mongoose';
import type { PageRequest, SortSpec } from '../../shared/application/pagination.js';
import { AppError } from '../../shared/domain/app-error.js';
import { currentSession } from '../../shared/infrastructure/mongo/mongo-unit-of-work.js';
import { escapeRegex } from '../../shared/infrastructure/mongo/escape-regex.js';
import {
  ProductRepository,
  type NewProduct,
  type NewVariant,
  type ProductFilter,
  type ProductPatch,
  type VariantPatch,
} from '../application/product.repository.js';
import { PUBLIC_STATUSES, type Product } from '../domain/product.js';
import { ProductDoc } from './product.schema.js';

interface RawProduct {
  _id: Types.ObjectId;
  name: Product['name'];
  description: Product['description'];
  slug: string;
  categoryId: Types.ObjectId;
  supplierId?: Types.ObjectId | null;
  status: Product['status'];
  price: number;
  supplierCost: number;
  discount?: { type: 'percentage' | 'fixed'; value: number; startsAt?: Date | null; endsAt?: Date | null } | null;
  isRecommended: boolean;
  ratingAverage?: number;
  ratingCount?: number;
  seo: Product['seo'];
  mediaIds: string[];
  videoId?: string | null;
  variants: {
    _id: Types.ObjectId;
    sku?: string | null;
    color?: { name: Product['name']; hex?: string | null } | null;
    size?: string | null;
    quantity: number;
    reserved?: number;
    imageIds: string[];
  }[];
  createdAt: Date;
  updatedAt: Date;
}

export function toDomain(raw: RawProduct): Product {
  return {
    id: raw._id.toString(),
    name: { ar: raw.name.ar, en: raw.name.en },
    description: { ar: raw.description.ar, en: raw.description.en },
    slug: raw.slug,
    categoryId: raw.categoryId.toString(),
    supplierId: raw.supplierId?.toString(),
    status: raw.status,
    price: raw.price,
    supplierCost: raw.supplierCost,
    discount: raw.discount
      ? {
          type: raw.discount.type,
          value: raw.discount.value,
          startsAt: raw.discount.startsAt ?? undefined,
          endsAt: raw.discount.endsAt ?? undefined,
        }
      : undefined,
    isRecommended: raw.isRecommended,
    ratingAverage: raw.ratingAverage ?? 0,
    ratingCount: raw.ratingCount ?? 0,
    seo: {
      title: { ar: raw.seo.title.ar, en: raw.seo.title.en },
      description: { ar: raw.seo.description.ar, en: raw.seo.description.en },
      keywords: { ar: raw.seo.keywords?.ar ?? [], en: raw.seo.keywords?.en ?? [] },
    },
    mediaIds: raw.mediaIds ?? [],
    videoId: raw.videoId ?? undefined,
    variants: (raw.variants ?? []).map((v) => ({
      id: v._id.toString(),
      sku: v.sku ?? undefined,
      color: v.color ? { name: { ar: v.color.name.ar, en: v.color.name.en }, hex: v.color.hex ?? undefined } : undefined,
      size: v.size ?? undefined,
      quantity: v.quantity,
      reserved: v.reserved ?? 0,
      imageIds: v.imageIds ?? [],
    })),
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

const oid = (id: string) => new Types.ObjectId(id);
const isDuplicate = (error: unknown) => (error as { code?: number }).code === 11000;

/** Mirrors `salePrice()` in the domain (percentages round half up). */
function salePriceExpression(now: Date) {
  const startOk = {
    $or: [{ $eq: [{ $ifNull: ['$discount.startsAt', null] }, null] }, { $lte: ['$discount.startsAt', now] }],
  };
  const endOk = {
    $or: [{ $eq: [{ $ifNull: ['$discount.endsAt', null] }, null] }, { $gt: ['$discount.endsAt', now] }],
  };
  return {
    $cond: [
      { $and: [{ $ne: [{ $ifNull: ['$discount', null] }, null] }, startOk, endOk] },
      {
        $cond: [
          { $eq: ['$discount.type', 'percentage'] },
          {
            $floor: {
              $divide: [{ $add: [{ $multiply: ['$price', { $subtract: [100, '$discount.value'] }] }, 50] }, 100],
            },
          },
          { $max: [0, { $subtract: ['$price', '$discount.value'] }] },
        ],
      },
      '$price',
    ],
  };
}

@Injectable()
export class MongoProductRepository extends ProductRepository {
  constructor(@InjectModel(ProductDoc.name) private readonly model: Model<ProductDoc>) {
    super();
  }

  async create(product: NewProduct) {
    try {
      const [doc] = await this.model.create(
        [
          {
            ...product,
            categoryId: oid(product.categoryId),
            supplierId: product.supplierId ? oid(product.supplierId) : null,
            discount: product.discount ?? null,
            videoId: product.videoId ?? null,
          },
        ],
        { session: currentSession() },
      );
      return toDomain(doc!.toObject() as unknown as RawProduct);
    } catch (error) {
      if (isDuplicate(error)) throw new AppError('SLUG_ALREADY_EXISTS', { cause: error });
      throw error;
    }
  }

  async findById(id: string) {
    if (!isValidObjectId(id)) return null;
    const raw = await this.model.findById(id).session(currentSession() ?? null).lean<RawProduct>();
    return raw ? toDomain(raw) : null;
  }

  async findBySlug(slug: string) {
    const raw = await this.model.findOne({ slug }).session(currentSession() ?? null).lean<RawProduct>();
    return raw ? toDomain(raw) : null;
  }

  async list(filter: ProductFilter, page: PageRequest, sort: SortSpec[], now: Date) {
    const base: Record<string, unknown> = {};
    if (filter.statuses) base.status = { $in: filter.statuses };
    if (filter.categoryId) base.categoryId = oid(filter.categoryId);
    else if (filter.categoryIds) base.categoryId = { $in: filter.categoryIds.map(oid) };
    if (filter.excludeIds?.length) base._id = { $nin: filter.excludeIds.filter((id) => isValidObjectId(id)).map(oid) };
    if (filter.supplierId) base.supplierId = oid(filter.supplierId);
    if (filter.isRecommended !== undefined) base.isRecommended = filter.isRecommended;
    if (filter.search) {
      const rx = new RegExp(escapeRegex(filter.search), 'i');
      base.$or = [{ 'name.ar': rx }, { 'name.en': rx }, { slug: rx }];
    }

    const after: Record<string, unknown> = {};
    if (filter.minPrice !== undefined || filter.maxPrice !== undefined) {
      after.salePrice = {
        ...(filter.minPrice === undefined ? {} : { $gte: filter.minPrice }),
        ...(filter.maxPrice === undefined ? {} : { $lte: filter.maxPrice }),
      };
    }
    if (filter.availability === 'in_stock') {
      after.$and = [{ status: 'active' }, { totalQuantity: { $gt: 0 } }];
    } else if (filter.availability === 'out_of_stock') {
      after.$or = [{ status: { $ne: 'active' } }, { totalQuantity: { $lte: 0 } }];
    }

    const pipeline: PipelineStage[] = [
      { $match: base },
      { $addFields: { salePrice: salePriceExpression(now), totalQuantity: { $sum: '$variants.quantity' } } },
      ...(Object.keys(after).length ? [{ $match: after } as PipelineStage] : []),
      {
        $facet: {
          items: [
            { $sort: { ...Object.fromEntries(sort.map((s) => [s.field, s.direction])), _id: 1 } },
            { $skip: page.skip },
            { $limit: page.limit },
          ],
          total: [{ $count: 'n' }],
        },
      },
    ];
    const [result] = await this.model.aggregate<{ items: RawProduct[]; total: { n: number }[] }>(pipeline);
    return { items: (result?.items ?? []).map(toDomain), total: result?.total[0]?.n ?? 0 };
  }

  async update(id: string, patch: ProductPatch) {
    if (!isValidObjectId(id)) return null;
    const set: Record<string, unknown> = { ...patch };
    if (patch.categoryId) set.categoryId = oid(patch.categoryId);
    if (patch.supplierId !== undefined) set.supplierId = patch.supplierId ? oid(patch.supplierId) : null;
    try {
      const raw = await this.model
        .findByIdAndUpdate(id, { $set: set }, { returnDocument: 'after', session: currentSession() })
        .lean<RawProduct>();
      return raw ? toDomain(raw) : null;
    } catch (error) {
      if (isDuplicate(error)) throw new AppError('SLUG_ALREADY_EXISTS', { cause: error });
      throw error;
    }
  }

  async addVariant(id: string, variant: NewVariant) {
    if (!isValidObjectId(id)) return null;
    const raw = await this.model
      .findByIdAndUpdate(id, { $push: { variants: variant } }, { returnDocument: 'after', session: currentSession() })
      .lean<RawProduct>();
    return raw ? toDomain(raw) : null;
  }

  async updateVariant(id: string, variantId: string, patch: VariantPatch) {
    if (!isValidObjectId(id) || !isValidObjectId(variantId)) return null;
    const set = Object.fromEntries(
      Object.entries(patch)
        .filter(([, value]) => value !== undefined)
        .map(([key, value]) => [`variants.$[v].${key}`, value]),
    );
    const raw = await this.model
      .findOneAndUpdate(
        { _id: id, 'variants._id': variantId },
        { $set: set },
        { returnDocument: 'after', arrayFilters: [{ 'v._id': oid(variantId) }], session: currentSession() },
      )
      .lean<RawProduct>();
    return raw ? toDomain(raw) : null;
  }

  async adjustVariantStock(id: string, variantId: string, delta: number, reservedDelta = 0) {
    if (!isValidObjectId(id) || !isValidObjectId(variantId)) return null;
    const variant: Record<string, unknown> = { _id: oid(variantId) };
    if (delta < 0) variant.quantity = { $gte: -delta };
    if (reservedDelta < 0) variant.reserved = { $gte: -reservedDelta };
    const before = await this.model
      .findOneAndUpdate(
        { _id: id, variants: { $elemMatch: variant } },
        { $inc: { 'variants.$[v].quantity': delta, 'variants.$[v].reserved': reservedDelta } },
        { returnDocument: 'before', arrayFilters: [{ 'v._id': oid(variantId) }], session: currentSession() },
      )
      .lean<RawProduct>();
    const level = before?.variants.find((v) => v._id.toString() === variantId);
    if (!level) return null;
    const available = level.quantity;
    const reserved = level.reserved ?? 0;
    return { before: { available, reserved }, after: { available: available + delta, reserved: reserved + reservedDelta } };
  }

  async removeVariant(id: string, variantId: string) {
    if (!isValidObjectId(id) || !isValidObjectId(variantId)) return null;
    const raw = await this.model
      .findOneAndUpdate(
        { _id: id, 'variants._id': variantId },
        { $pull: { variants: { _id: oid(variantId) } } },
        { returnDocument: 'after', session: currentSession() },
      )
      .lean<RawProduct>();
    return raw ? toDomain(raw) : null;
  }

  async delete(id: string) {
    return (await this.model.deleteOne({ _id: id }, { session: currentSession() })).deletedCount === 1;
  }

  async setRating(id: string, average: number, count: number) {
    if (!isValidObjectId(id)) return null;
    const raw = await this.model
      .findByIdAndUpdate(id, { $set: { ratingAverage: average, ratingCount: count } }, { returnDocument: 'after', session: currentSession() })
      .lean<RawProduct>();
    return raw ? toDomain(raw) : null;
  }

  async findRelated(categoryId: string, excludeId: string, limit: number) {
    const raws = await this.model
      .find({ categoryId: oid(categoryId), _id: { $ne: oid(excludeId) }, status: { $in: PUBLIC_STATUSES } })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean<RawProduct[]>();
    return raws.map(toDomain);
  }

  async findByIds(ids: string[]) {
    const valid = ids.filter((id) => isValidObjectId(id)).map(oid);
    if (!valid.length) return [];
    const raws = await this.model.find({ _id: { $in: valid } }).session(currentSession() ?? null).lean<RawProduct[]>();
    return raws.map(toDomain);
  }

  countPublished() {
    return this.model.countDocuments({ status: { $in: PUBLIC_STATUSES } });
  }

  async findPublishedBatch(afterId: string | undefined, limit: number) {
    const raws = await this.model
      .find({ status: { $in: PUBLIC_STATUSES }, ...(afterId ? { _id: { $gt: oid(afterId) } } : {}) })
      .sort({ _id: 1 })
      .limit(limit)
      .lean<RawProduct[]>();
    return raws.map(toDomain);
  }

  async findIdsWithDatedDiscount() {
    const rows = await this.model
      .find({ $or: [{ 'discount.startsAt': { $ne: null } }, { 'discount.endsAt': { $ne: null } }] }, { _id: 1 })
      .lean<{ _id: Types.ObjectId }[]>();
    return rows.map((r) => r._id.toString());
  }
}

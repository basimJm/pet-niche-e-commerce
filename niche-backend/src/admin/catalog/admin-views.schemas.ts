import { z } from 'zod';
import { Id, IsoDateTime, LocalizedText, MediaView, Money } from '../../shared/swagger/common-schemas.js';

export const AdminDeleted = z.strictObject({ deleted: z.literal(true) }).meta({ id: 'AdminDeleted' });

const Discount = z.strictObject({
  type: z.enum(['percentage', 'fixed']),
  value: z.number().int(),
  startsAt: IsoDateTime.nullable(),
  endsAt: IsoDateTime.nullable(),
});

const Variant = z.strictObject({
  id: Id,
  sku: z.string().nullable(),
  color: z.strictObject({ name: LocalizedText, hex: z.string().optional() }).nullable(),
  size: z.string().nullable(),
  quantity: z.number().int(),
  available: z.number().int(),
  reserved: z.number().int(),
  imageIds: z.array(Id),
});

export const AdminProduct = z
  .strictObject({
    id: Id,
    slug: z.string(),
    name: LocalizedText,
    description: LocalizedText,
    categoryId: Id,
    supplierId: Id.nullable(),
    status: z.enum(['draft', 'active', 'out_of_stock', 'archived']),
    price: Money,
    supplierCost: Money,
    discount: Discount.nullable(),
    discountActive: z.boolean(),
    salePrice: Money,
    isRecommended: z.boolean(),
    seo: z.strictObject({
      title: LocalizedText,
      description: LocalizedText,
      keywords: z.strictObject({ ar: z.array(z.string()), en: z.array(z.string()) }),
    }),
    mediaIds: z.array(Id),
    images: z.array(MediaView),
    video: MediaView.nullable(),
    totalQuantity: z.number().int(),
    variants: z.array(Variant),
    createdAt: IsoDateTime,
    updatedAt: IsoDateTime,
  })
  .meta({ id: 'AdminProduct' });

export const AdminCategory = z
  .strictObject({
    id: Id,
    slug: z.string(),
    name: LocalizedText,
    description: LocalizedText,
    imageId: Id.nullable(),
    image: MediaView.nullable(),
    sortOrder: z.number().int(),
    isActive: z.boolean(),
    createdAt: IsoDateTime,
    updatedAt: IsoDateTime,
  })
  .meta({ id: 'AdminCategory' });

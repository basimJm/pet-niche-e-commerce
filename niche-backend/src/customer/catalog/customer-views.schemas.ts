import { z } from 'zod';
import { Id, IsoDateTime, LocalizedText, MediaView, Money } from '../../shared/swagger/common-schemas.js';

const Rating = z.strictObject({ average: z.number(), count: z.number().int() });

export const CustomerCategory = z
  .strictObject({ id: Id, slug: z.string(), name: LocalizedText, description: LocalizedText, image: MediaView.nullable() })
  .meta({ id: 'CustomerCategory' });

export const CustomerSitemapProduct = z
  .strictObject({ slug: z.string(), updatedAt: IsoDateTime })
  .meta({ id: 'CustomerSitemapProduct' });

export const CustomerProductCard = z
  .strictObject({
    id: Id,
    slug: z.string(),
    name: LocalizedText,
    categoryId: Id,
    inStock: z.boolean(),
    price: Money,
    salePrice: Money,
    onSale: z.boolean(),
    rating: Rating,
    image: MediaView.nullable(),
  })
  .meta({ id: 'CustomerProductCard' });

export const CustomerProduct = z
  .strictObject({
    id: Id,
    slug: z.string(),
    name: LocalizedText,
    description: LocalizedText,
    categoryId: Id,
    status: z.enum(['active', 'out_of_stock']),
    inStock: z.boolean(),
    price: Money,
    salePrice: Money,
    onSale: z.boolean(),
    discount: z.strictObject({ type: z.enum(['percentage', 'fixed']), value: z.number().int(), endsAt: IsoDateTime.nullable() }).nullable(),
    rating: Rating,
    isRecommended: z.boolean(),
    seo: z.strictObject({
      title: LocalizedText,
      description: LocalizedText,
      keywords: z.strictObject({ ar: z.array(z.string()), en: z.array(z.string()) }),
    }),
    images: z.array(MediaView),
    video: MediaView.nullable(),
    variants: z.array(
      z.strictObject({
        id: Id,
        sku: z.string().nullable(),
        color: z.strictObject({ name: LocalizedText, hex: z.string().optional() }).nullable(),
        size: z.string().nullable(),
        inStock: z.boolean(),
        images: z.array(MediaView),
      }),
    ),
    createdAt: IsoDateTime,
  })
  .meta({ id: 'CustomerProduct' });

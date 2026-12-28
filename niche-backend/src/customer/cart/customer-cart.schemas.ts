import { z } from 'zod';
import { CustomerProductCard } from '../catalog/customer-views.schemas.js';
import { Id, LocalizedText, MediaView, Money } from '../../shared/swagger/common-schemas.js';

export const CustomerCartLine = z
  .strictObject({
    variantId: Id,
    product: CustomerProductCard,
    variant: z.strictObject({
      id: Id,
      sku: z.string().nullable(),
      color: z.strictObject({ name: LocalizedText, hex: z.string().optional() }).nullable(),
      size: z.string().nullable(),
      image: MediaView.nullable(),
    }),
    quantity: z.number().int(),
    maxQuantity: z.number().int(),
    unitPrice: Money,
    salePrice: Money,
    lineTotal: Money,
    issue: z.enum(['unavailable', 'insufficient_stock']).nullable(),
  })
  .meta({ id: 'CustomerCartLine' });

export const CustomerCart = z
  .strictObject({
    items: z.array(CustomerCartLine),
    itemCount: z.number().int(),
    subtotal: Money,
    minOrderValue: Money,
    meetsMinimumOrder: z.boolean(),
    checkoutReady: z.boolean(),
  })
  .meta({ id: 'CustomerCart' });

export const CustomerCartCleared = z.strictObject({ cleared: z.literal(true) }).meta({ id: 'CustomerCartCleared' });

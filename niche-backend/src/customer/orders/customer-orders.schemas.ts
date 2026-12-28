import { z } from 'zod';
import { Id, IsoDateTime, LocalizedText, MediaView, Money } from '../../shared/swagger/common-schemas.js';

const summaryShape = {
  id: Id,
  orderNumber: z.string(),
  status: z.string().meta({ description: 'RECEIVED, CONFIRMED, PREPARING, ON_THE_WAY, DELIVERED or a side state such as CANCELLED.' }),
  createdAt: IsoDateTime,
  itemCount: z.number().int(),
  total: Money,
  canCancel: z.boolean(),
};

export const CustomerOrderSummary = z.strictObject(summaryShape).meta({ id: 'CustomerOrderSummary' });

export const CustomerOrder = z
  .strictObject({
    ...summaryShape,
    items: z.array(
      z.strictObject({
        id: Id,
        productId: Id,
        variantId: Id,
        name: LocalizedText,
        variant: z.strictObject({ sku: z.string().optional(), color: LocalizedText.optional(), size: z.string().optional() }),
        image: MediaView.nullable(),
        quantity: z.number().int(),
        unitPrice: Money,
        salePrice: Money,
        lineTotal: Money,
      }),
    ),
    address: z.strictObject({
      recipientName: z.string(),
      phone: z.string(),
      countryCode: z.string(),
      cityId: Id,
      areaId: Id,
      cityName: LocalizedText,
      areaName: LocalizedText,
      street: z.string(),
      building: z.string().nullable(),
      apartment: z.string().nullable(),
      deliveryNotes: z.string().nullable(),
    }),
    subtotal: Money,
    discountAmount: Money,
    deliveryFee: Money,
    refundedAmount: Money,
    trackingNumber: z.string().nullable(),
    deliveryPerson: z.strictObject({ name: z.string().nullable(), phone: z.string().nullable() }).nullable(),
    timeline: z.array(z.strictObject({ status: z.string(), at: IsoDateTime })),
  })
  .meta({ id: 'CustomerOrder' });

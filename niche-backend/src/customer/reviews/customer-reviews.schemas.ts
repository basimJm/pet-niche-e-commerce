import { z } from 'zod';
import { Id, IsoDateTime, LocalizedText } from '../../shared/swagger/common-schemas.js';

export const CustomerReview = z
  .strictObject({
    id: Id,
    authorName: z.string(),
    rating: z.number().int(),
    comment: z.string(),
    verifiedBuyer: z.boolean(),
    createdAt: IsoDateTime,
    editedAt: IsoDateTime.nullable(),
  })
  .meta({ id: 'CustomerReview' });

export const CustomerOwnReview = z
  .strictObject({
    id: Id,
    productId: Id,
    rating: z.number().int(),
    comment: z.string(),
    hidden: z.boolean(),
    createdAt: IsoDateTime,
    editedAt: IsoDateTime.nullable(),
  })
  .meta({ id: 'CustomerOwnReview' });

export const CustomerOwnReviewListItem = CustomerOwnReview.extend({
  productName: LocalizedText.nullable(),
  productSlug: z.string().nullable(),
}).meta({ id: 'CustomerOwnReviewListItem' });

export const CustomerRatingSummary = z
  .strictObject({
    average: z.number(),
    count: z.number().int(),
    distribution: z.strictObject({ 1: z.number().int(), 2: z.number().int(), 3: z.number().int(), 4: z.number().int(), 5: z.number().int() }),
  })
  .meta({ id: 'CustomerRatingSummary' });

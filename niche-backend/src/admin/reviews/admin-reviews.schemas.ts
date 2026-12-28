import { z } from 'zod';
import { Id, IsoDateTime, LocalizedText } from '../../shared/swagger/common-schemas.js';

export const AdminReview = z
  .strictObject({
    id: Id,
    productId: Id,
    productName: LocalizedText.nullable(),
    productSlug: z.string().nullable(),
    customerId: Id,
    authorName: z.string(),
    rating: z.number().int(),
    comment: z.string(),
    verifiedBuyer: z.boolean().nullable(),
    hidden: z.boolean(),
    hiddenReason: z.string().nullable(),
    hiddenAt: IsoDateTime.nullable(),
    createdAt: IsoDateTime,
    editedAt: IsoDateTime.nullable(),
  })
  .meta({ id: 'AdminReview' });

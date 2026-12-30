import { z } from 'zod';
import { STOCK_MOVEMENT_TYPES } from '../../products/domain/stock-movement.js';
import { Id, IsoDateTime } from '../../shared/swagger/common-schemas.js';

export const AdminStockMovement = z
  .strictObject({
    id: Id,
    type: z.enum(STOCK_MOVEMENT_TYPES),
    productId: Id,
    variantId: Id,
    orderId: Id.nullable(),
    itemId: Id.nullable(),
    quantity: z.number().int(),
    availableDelta: z.number().int(),
    reservedDelta: z.number().int(),
    availableBefore: z.number().int(),
    availableAfter: z.number().int(),
    reservedBefore: z.number().int(),
    reservedAfter: z.number().int(),
    actor: z.strictObject({ type: z.enum(['customer', 'admin', 'system']), id: Id.nullable() }),
    reason: z.string().nullable(),
    at: IsoDateTime,
  })
  .meta({ id: 'AdminStockMovement' });

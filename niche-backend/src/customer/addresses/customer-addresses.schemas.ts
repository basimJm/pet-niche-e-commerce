import { z } from 'zod';
import { Id, IsoDateTime } from '../../shared/swagger/common-schemas.js';

export const CustomerAddress = z
  .strictObject({
    id: Id,
    label: z.string().nullable(),
    recipientName: z.string(),
    phone: z.string(),
    countryCode: z.string(),
    cityId: Id,
    areaId: Id,
    street: z.string(),
    building: z.string().nullable(),
    apartment: z.string().nullable(),
    deliveryNotes: z.string().nullable(),
    isDefault: z.boolean(),
    createdAt: IsoDateTime,
  })
  .meta({ id: 'CustomerAddress' });

export const CustomerAddressDeleted = z.strictObject({ deleted: z.literal(true) }).meta({ id: 'CustomerAddressDeleted' });

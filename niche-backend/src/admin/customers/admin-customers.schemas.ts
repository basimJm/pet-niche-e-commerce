import { z } from 'zod';
import { Id, IsoDateTime } from '../../shared/swagger/common-schemas.js';

export const AdminCustomer = z
  .strictObject({
    id: Id,
    phone: z.string(),
    firstName: z.string(),
    lastName: z.string(),
    status: z.enum(['active', 'blocked']),
    blockedAt: IsoDateTime.nullable(),
    blockReason: z.string().nullable(),
    notes: z.string(),
    tags: z.array(z.string()),
    lastLoginAt: IsoDateTime.nullable(),
    createdAt: IsoDateTime,
  })
  .meta({ id: 'AdminCustomer' });

export const AdminCustomerAddress = z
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
  .meta({ id: 'AdminCustomerAddress' });

export const AdminCustomerDetail = AdminCustomer.extend({ addresses: z.array(AdminCustomerAddress) })
  .strict()
  .meta({ id: 'AdminCustomerDetail' });

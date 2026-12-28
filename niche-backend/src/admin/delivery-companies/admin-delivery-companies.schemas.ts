import { z } from 'zod';
import { Id, IsoDateTime, Money } from '../../shared/swagger/common-schemas.js';

const companyShape = {
  id: Id,
  name: z.string(),
  contactPerson: z.string().nullable(),
  phone: z.string().nullable(),
  email: z.string().nullable(),
  isActive: z.boolean(),
  notes: z.string(),
  zoneCosts: z.array(z.strictObject({ areaId: Id, cost: Money })),
  createdAt: IsoDateTime,
};

export const AdminDeliveryCompany = z.strictObject(companyShape).meta({ id: 'AdminDeliveryCompany' });

export const AdminDeliveryBalance = z
  .strictObject({
    count: z.number().int(),
    amount: Money,
    payableCount: z.number().int(),
    payable: Money,
    net: z.number().int(),
  })
  .meta({ id: 'AdminDeliveryBalance' });

export const AdminDeliveryCompanyDetail = z
  .strictObject({ ...companyShape, balance: AdminDeliveryBalance })
  .meta({ id: 'AdminDeliveryCompanyDetail' });

export const AdminDeliverySettlement = z
  .strictObject({
    orderId: Id,
    orderNumber: z.string(),
    attemptId: z.string(),
    companyId: Id,
    direction: z.enum(['RECEIVE', 'PAY']),
    deliveredAt: IsoDateTime.nullable(),
    occurredAt: IsoDateTime,
    expected: Money,
    status: z.enum(['PENDING', 'SETTLED']),
    receivedAmount: Money.nullable(),
    receivedAt: IsoDateTime.nullable(),
    netGroupId: z.string().nullable(),
    note: z.string().optional(),
  })
  .meta({ id: 'AdminDeliverySettlement' });

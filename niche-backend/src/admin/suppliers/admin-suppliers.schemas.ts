import { z } from 'zod';
import { Id, IsoDateTime, LocalizedText, Money } from '../../shared/swagger/common-schemas.js';

const supplierShape = {
  id: Id,
  name: z.string(),
  company: z.string().nullable(),
  contactPerson: z.string().nullable(),
  phone: z.string().nullable(),
  whatsapp: z.string().nullable(),
  email: z.string().nullable(),
  address: z.string().nullable(),
  isActive: z.boolean(),
  notes: z.string(),
  createdAt: IsoDateTime,
};

export const AdminSupplier = z.strictObject(supplierShape).meta({ id: 'AdminSupplier' });

const Count = z.strictObject({ orders: z.number().int(), amount: Money });

export const AdminSupplierDetail = z
  .strictObject({
    ...supplierShape,
    products: z.strictObject({ total: z.number().int(), active: z.number().int(), outOfStock: z.number().int() }),
    outstanding: Count,
    paid: Count,
    performance: z.strictObject({
      orders: z.number().int(),
      delivered: z.number().int(),
      problemOrders: z.number().int(),
      problemRate: z.number(),
    }),
  })
  .meta({ id: 'AdminSupplierDetail' });

export const AdminSupplierProduct = z
  .strictObject({
    id: Id,
    name: LocalizedText,
    status: z.string(),
    price: Money,
    supplierCost: Money,
    stock: z.number().int(),
  })
  .meta({ id: 'AdminSupplierProduct' });

export const AdminSupplierPayable = z
  .strictObject({
    orderId: Id,
    orderNumber: z.string(),
    supplierId: Id,
    deliveredAt: IsoDateTime,
    amountDue: Money,
    status: z.enum(['PENDING', 'SETTLED']),
    paidAmount: Money.nullable(),
    paidAt: IsoDateTime.nullable(),
    reference: z.string().optional(),
    note: z.string().optional(),
  })
  .meta({ id: 'AdminSupplierPayable' });

export const AdminSupplierPayablesPending = z.strictObject({ count: z.number().int(), amount: Money });

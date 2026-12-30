import { z } from 'zod';
import { Id, IsoDateTime, LocalizedText, MediaView, Money } from '../../shared/swagger/common-schemas.js';
import { ORDER_STATUSES, SUPPLIER_STATUSES } from '../../orders/domain/order-status.js';

const OrderStatus = z.enum(ORDER_STATUSES);
const ReturnKind = z.enum(['AFTER_DELIVERY', 'DELIVERY_FAILED']);

export const AdminOrderSupplier = z
  .strictObject({ supplierId: Id, status: z.enum(SUPPLIER_STATUSES).nullable() })
  .meta({ id: 'AdminOrderSupplier' });

export const AdminOrderListItem = z
  .strictObject({
    id: Id,
    orderNumber: z.string(),
    customerId: Id,
    customerName: z.string().nullable(),
    customerPhone: z.string().nullable(),
    deliveryAreaName: LocalizedText.nullable(),
    deliveryCityName: LocalizedText.nullable(),
    status: OrderStatus,
    customerStatus: z.string(),
    preparationStarted: z.boolean(),
    version: z.number().int(),
    total: Money,
    deliveryFee: Money,
    returnKind: ReturnKind.nullable(),
    suppliers: z.array(AdminOrderSupplier),
    createdAt: IsoDateTime,
    updatedAt: IsoDateTime,
  })
  .meta({ id: 'AdminOrderListItem' });

const AdminOrderItemSwitch = z
  .strictObject({
    at: IsoDateTime,
    adminId: Id,
    fromProductId: Id,
    fromVariantId: Id,
    fromSupplierId: Id,
    fromSupplierCost: Money,
    reason: z.string().nullable().optional(),
  })
  .meta({ id: 'AdminOrderItemSwitch' });

export const AdminOrderItem = z
  .strictObject({
    id: z.string(),
    productId: Id,
    variantId: Id,
    name: LocalizedText,
    // Mongo drops an empty label object, so the key is absent for items without sku/color/size.
    variantLabel: z.strictObject({ sku: z.string().nullable().optional(), color: LocalizedText.nullable().optional(), size: z.string().nullable().optional() }).optional(),
    imageId: Id.nullable().optional(),
    image: MediaView.nullable(),
    quantity: z.number().int(),
    originalPrice: Money,
    salePrice: Money,
    fulfillProductId: Id,
    fulfillVariantId: Id,
    supplierId: Id,
    supplierCost: Money,
    stockHeld: z.boolean(),
    stockReserved: z.boolean(),
    switches: z.array(AdminOrderItemSwitch),
  })
  .meta({ id: 'AdminOrderItem' });

export const AdminOrderAddress = z
  .strictObject({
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
  })
  .meta({ id: 'AdminOrderAddress' });

export const AdminOrderDeliveryAttempt = z
  .strictObject({
    id: z.string(),
    number: z.number().int(),
    companyId: Id,
    cost: Money,
    trackingNumber: z.string().nullable().optional(),
    personName: z.string().nullable().optional(),
    personPhone: z.string().nullable().optional(),
    outcome: z.enum(['PENDING', 'DELIVERED', 'FAILED']),
    createdAt: IsoDateTime,
    endedAt: IsoDateTime.nullable().optional(),
    voided: z.boolean(),
  })
  .meta({ id: 'AdminOrderDeliveryAttempt' });

export const AdminOrderRefund = z
  .strictObject({
    id: z.string(),
    amount: Money,
    supplierRefund: Money,
    supplierId: Id.nullable().optional(),
    note: z.string().nullable().optional(),
    at: IsoDateTime,
    adminId: Id,
    voided: z.boolean(),
  })
  .meta({ id: 'AdminOrderRefund' });

export const AdminOrderTimelineEntry = z
  .strictObject({
    id: z.string(),
    at: IsoDateTime,
    actor: z.strictObject({ type: z.enum(['customer', 'admin', 'system']), id: z.string().nullable().optional() }),
    kind: z.enum(['CREATED', 'STATUS', 'SUPPLIER', 'SWITCH', 'REFUND', 'SHIPMENT', 'CORRECTION']),
    from: OrderStatus.nullable().optional(),
    to: OrderStatus,
    customerStatus: z.string(),
    reason: z.string().nullable().optional(),
    note: z.string().nullable().optional(),
    corrects: z.string().nullable().optional(),
  })
  .meta({ id: 'AdminOrderTimelineEntry' });

export const AdminOrder = AdminOrderListItem.extend({
  source: z.enum(['cart', 'buy_now']),
  items: z.array(AdminOrderItem),
  address: AdminOrderAddress,
  grossAmount: Money,
  discountAmount: Money,
  subtotal: Money,
  notes: z.string(),
  deliveryAttempts: z.array(AdminOrderDeliveryAttempt),
  deliveryCostTotal: Money,
  refunds: z.array(AdminOrderRefund),
  refundedAmount: Money,
  refundedReturnUsed: z.boolean(),
  deliveredAt: IsoDateTime.nullable(),
  timeline: z.array(AdminOrderTimelineEntry),
})
  .strict()
  .meta({ id: 'AdminOrder' });

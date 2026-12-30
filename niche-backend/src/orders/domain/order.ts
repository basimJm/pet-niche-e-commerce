import type { StockMovementType } from '../../products/domain/stock-movement.js';
import type { LocalizedText } from '../../shared/domain/localized-text.js';
import type { OrderStatus, SupplierStatus } from './order-status.js';

export interface ItemSwitch {
  at: Date;
  adminId: string;
  fromProductId: string;
  fromVariantId: string;
  fromSupplierId: string;
  fromSupplierCost: number;
  reason?: string;
}

export interface OrderItem {
  id: string;
  /** What the customer ordered. */
  productId: string;
  variantId: string;
  name: LocalizedText;
  variantLabel: { sku?: string; color?: LocalizedText; size?: string };
  imageId?: string;
  quantity: number;
  /** Per unit, in fils, as the customer saw it. Never changes after ordering. */
  originalPrice: number;
  salePrice: number;
  /** What currently fulfils the item; differs from the ordered product after a supplier switch. */
  fulfillProductId: string;
  fulfillVariantId: string;
  supplierId: string;
  /** Private. Per unit, in fils. */
  supplierCost: number;
  /** True while this item's quantity is still taken out of stock; makes restoring happen once. */
  stockHeld: boolean;
  /**
   * True while the quantity sits in the variant's `reserved` count (from confirmation until delivered,
   * cancelled or returned). Missing on orders created before reservations; read as false.
   */
  stockReserved?: boolean;
  switches: ItemSwitch[];
}

export interface SupplierFulfillment {
  supplierId: string;
  /** null until the admin assigns the order. */
  status: SupplierStatus | null;
}

export interface AddressSnapshot {
  recipientName: string;
  phone: string;
  countryCode: string;
  cityId: string;
  areaId: string;
  cityName: LocalizedText;
  areaName: LocalizedText;
  street: string;
  building?: string;
  apartment?: string;
  deliveryNotes?: string;
}

export interface DeliveryAttempt {
  id: string;
  number: number;
  companyId: string;
  /** What the store paid the company for this attempt, in fils. */
  cost: number;
  trackingNumber?: string;
  personName?: string;
  personPhone?: string;
  outcome: 'PENDING' | 'DELIVERED' | 'FAILED';
  createdAt: Date;
  endedAt?: Date;
  voided: boolean;
}

export interface Refund {
  id: string;
  /** Returned to the customer, in fils. */
  amount: number;
  /** Optional amount the supplier gave back to the store. */
  supplierRefund: number;
  supplierId?: string;
  note?: string;
  at: Date;
  adminId: string;
  voided: boolean;
}

export type ReturnKind = 'AFTER_DELIVERY' | 'DELIVERY_FAILED';

export type Actor = { type: 'customer' | 'admin' | 'system'; id?: string };

/** One change of a variant's stock: `delta` moves the available count, `reservedDelta` the reserved count. */
export interface StockChange {
  productId: string;
  variantId: string;
  delta: number;
  /** Defaults to 0; stored timelines from before reservations have none. */
  reservedDelta?: number;
  type?: StockMovementType;
  itemId?: string;
}

/** Everything a status-changing action may touch, so a correction can put it back. */
export interface OrderSnapshot {
  status: OrderStatus;
  customerRank: number;
  preparationStarted: boolean;
  items: OrderItem[];
  suppliers: SupplierFulfillment[];
  deliveryAttempts: DeliveryAttempt[];
  refunds: Refund[];
  returnKind: ReturnKind | null;
  refundedReturnUsed: boolean;
  deliveredAt: Date | null;
}

export type TimelineKind = 'CREATED' | 'STATUS' | 'SUPPLIER' | 'SWITCH' | 'REFUND' | 'SHIPMENT' | 'CORRECTION';

export interface TimelineEntry {
  id: string;
  at: Date;
  actor: Actor;
  kind: TimelineKind;
  from?: OrderStatus;
  to: OrderStatus;
  /** What the customer sees after this entry. */
  customerStatus: string;
  reason?: string;
  note?: string;
  /** For CORRECTION: the entry that was undone. */
  corrects?: string;
  undo?: { before: OrderSnapshot; stock: StockChange[] };
}

export interface Order extends OrderSnapshot {
  id: string;
  orderNumber: string;
  customerId: string;
  version: number;
  address: AddressSnapshot;
  source: 'cart' | 'buy_now';
  /** Sum of original price x quantity. */
  grossAmount: number;
  /** Sum of (original - sale) x quantity. */
  discountAmount: number;
  /** Gross - discounts (net sales). */
  subtotal: number;
  deliveryFee: number;
  /** What the customer pays: subtotal + deliveryFee. */
  total: number;
  /** Private. */
  notes: string;
  timeline: TimelineEntry[];
  createdAt: Date;
  updatedAt: Date;
}

export function snapshotOf(order: Order): OrderSnapshot {
  return structuredClone({
    status: order.status,
    customerRank: order.customerRank,
    preparationStarted: order.preparationStarted,
    items: order.items,
    suppliers: order.suppliers,
    deliveryAttempts: order.deliveryAttempts,
    refunds: order.refunds,
    returnKind: order.returnKind,
    refundedReturnUsed: order.refundedReturnUsed,
    deliveredAt: order.deliveredAt,
  });
}

export const activeRefundTotal = (order: Pick<Order, 'refunds'>) =>
  order.refunds.filter((r) => !r.voided).reduce((sum, r) => sum + r.amount, 0);

export const deliveryCostTotal = (order: Pick<Order, 'deliveryAttempts'>) =>
  order.deliveryAttempts.filter((a) => !a.voided).reduce((sum, a) => sum + a.cost, 0);

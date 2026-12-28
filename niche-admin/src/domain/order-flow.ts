import type { AdminComponents } from '@niche/api-client';

export type OrderStatus = AdminComponents['schemas']['AdminOrder']['status'];
export type SupplierStep = 'ACCEPTED' | 'PREPARING' | 'READY';

/** What an order action needs from the admin before it can be sent. */
export type Requirement = 'companyAndCost' | 'person' | 'cost' | 'reason';

export interface FlowAction {
  to: OrderStatus;
  requires: Requirement[];
  tone: 'primary' | 'danger' | 'neutral';
}

const move = (to: OrderStatus, requires: Requirement[] = [], tone: FlowAction['tone'] = 'neutral'): FlowAction => ({ to, requires, tone });
const cancel = move('CANCELLED', ['reason'], 'danger');

/** The transitions an admin can trigger per status (docs/api/order-state-machine.md). Supplier steps are separate. */
export const FLOW: Record<OrderStatus, FlowAction[]> = {
  NEW: [move('CONFIRMED', [], 'primary'), move('REJECTED', ['reason'], 'danger'), cancel],
  CONFIRMED: [move('SUPPLIER_ASSIGNED', [], 'primary'), move('REJECTED', ['reason'], 'danger'), cancel],
  SUPPLIER_ASSIGNED: [move('REJECTED', ['reason'], 'danger'), cancel],
  SUPPLIER_ACCEPTED: [cancel],
  PREPARING: [cancel],
  READY_FOR_PICKUP: [move('DELIVERY_ASSIGNED', ['companyAndCost'], 'primary'), cancel],
  DELIVERY_ASSIGNED: [move('SHIPPED', [], 'primary'), cancel],
  SHIPPED: [move('ON_DELIVERY', ['person'], 'primary'), move('DELIVERY_FAILED', ['cost'], 'danger')],
  ON_DELIVERY: [move('DELIVERED', [], 'primary'), move('DELIVERY_FAILED', ['cost'], 'danger')],
  DELIVERY_FAILED: [move('DELIVERY_ASSIGNED', ['companyAndCost'], 'primary'), move('RETURNED')],
  DELIVERED: [move('RETURNED'), move('REFUNDED')],
  RETURNED: [move('REFUNDED')],
  REFUNDED: [move('RETURNED')],
  REJECTED: [],
  CANCELLED: [],
};

const SUPPLIER_FLOW: Record<string, SupplierStep> = { ASSIGNED: 'ACCEPTED', ACCEPTED: 'PREPARING', PREPARING: 'READY' };

/** Next step a supplier can report, or null when nothing is left to do. */
export const nextSupplierStep = (status: string | null): SupplierStep | null => (status ? (SUPPLIER_FLOW[status] ?? null) : null);

const SWITCHABLE: OrderStatus[] = ['SUPPLIER_ASSIGNED', 'SUPPLIER_ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP'];
export const canSwitchSupplier = (status: OrderStatus): boolean => SWITCHABLE.includes(status);
export const canRefund = (status: OrderStatus): boolean => ['DELIVERED', 'RETURNED', 'REFUNDED'].includes(status);
export const canEditShipment = (status: OrderStatus): boolean => ['DELIVERY_ASSIGNED', 'SHIPPED', 'ON_DELIVERY', 'DELIVERED', 'DELIVERY_FAILED'].includes(status);
export const ORDER_STATUSES = Object.keys(FLOW) as OrderStatus[];

export type StatusTone = 'neutral' | 'good' | 'warn' | 'bad' | 'info';

const TONES: Record<OrderStatus, StatusTone> = {
  NEW: 'info',
  CONFIRMED: 'info',
  SUPPLIER_ASSIGNED: 'info',
  SUPPLIER_ACCEPTED: 'info',
  PREPARING: 'warn',
  READY_FOR_PICKUP: 'warn',
  DELIVERY_ASSIGNED: 'warn',
  SHIPPED: 'warn',
  ON_DELIVERY: 'warn',
  DELIVERED: 'good',
  DELIVERY_FAILED: 'bad',
  RETURNED: 'bad',
  REFUNDED: 'neutral',
  REJECTED: 'bad',
  CANCELLED: 'neutral',
};

/** Badge colour of an order status: green when done, red when something went wrong. */
export const statusTone = (status: OrderStatus): StatusTone => TONES[status];

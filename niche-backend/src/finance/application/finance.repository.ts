export interface SupplierPayment {
  orderId: string;
  supplierId: string;
  /** Fils paid to the supplier for this order. */
  amount: number;
  paidAt: Date;
  adminId: string;
  reference?: string;
  note?: string;
}

export interface DeliverySettlement {
  orderId: string;
  /** The delivery attempt (shipment) that was settled. */
  attemptId: string;
  companyId: string;
  /** RECEIVE: delivered shipment. PAY: failed attempt whose cost the store owes the company. */
  direction: 'RECEIVE' | 'PAY';
  /** Fils received from the company (RECEIVE) or paid to it (PAY). */
  amount: number;
  /** Shared by the entries closed together in one netted settlement. */
  netGroupId?: string;
  receivedAt: Date;
  adminId: string;
  note?: string;
}

export interface LedgerFilter {
  orderIds?: string[];
  from?: Date;
  to?: Date;
}

/**
 * Money tracks kept outside the order status: supplier payments per (order, supplier) and delivery
 * settlements per shipment. A record means "paid"/"received"; no record means pending.
 */
export abstract class FinanceLedger {
  abstract listPayments(filter: LedgerFilter & { supplierId?: string }): Promise<SupplierPayment[]>;
  /** False when the (order, supplier) pair is already recorded. */
  abstract addPayment(payment: SupplierPayment): Promise<boolean>;
  abstract removePayment(orderId: string, supplierId: string): Promise<boolean>;
  abstract listSettlements(filter: LedgerFilter & { companyId?: string }): Promise<DeliverySettlement[]>;
  /** False when the shipment is already recorded. */
  abstract addSettlement(settlement: DeliverySettlement): Promise<boolean>;
  abstract removeSettlement(orderId: string, attemptId: string): Promise<boolean>;
}

/** Looks up category data for products without importing the catalog modules. */
export abstract class ProductCategoryLookup {
  abstract categoriesOf(productIds: string[]): Promise<Map<string, { id: string; name: { ar: string; en: string } }>>;
}

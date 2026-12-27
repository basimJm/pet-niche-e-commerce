export type CustomerStatus = 'active' | 'blocked';

export interface Customer {
  id: string;
  phone: string;
  firstName: string;
  lastName: string;
  status: CustomerStatus;
  blockedAt?: Date;
  blockReason?: string;
  /** Internal admin notes: must never be exposed to customers. */
  notes: string;
  /** Internal admin tags: must never be exposed to customers. */
  tags: string[];
  lastLoginAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface Supplier {
  id: string;
  name: string;
  company?: string;
  contactPerson?: string;
  phone?: string;
  whatsapp?: string;
  email?: string;
  address?: string;
  isActive: boolean;
  /** Private; admin only. */
  notes: string;
  createdAt: Date;
}

export type SupplierInput = Omit<Supplier, 'id' | 'createdAt'>;

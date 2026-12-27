export interface Address {
  id: string;
  customerId: string;
  label?: string;
  recipientName: string;
  phone: string;
  countryCode: string;
  cityId: string;
  areaId: string;
  street: string;
  building?: string;
  apartment?: string;
  deliveryNotes?: string;
  isDefault: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export type NewAddress = Omit<Address, 'id' | 'customerId' | 'isDefault' | 'createdAt' | 'updatedAt'>;

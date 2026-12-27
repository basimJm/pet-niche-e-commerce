export interface ZoneCost {
  areaId: string;
  /** What the company charges the store for delivering to this area, in fils. */
  cost: number;
}

export interface DeliveryCompany {
  id: string;
  name: string;
  contactPerson?: string;
  phone?: string;
  email?: string;
  isActive: boolean;
  /** Private; admin only. */
  notes: string;
  zoneCosts: ZoneCost[];
  createdAt: Date;
}

export type DeliveryCompanyInput = Omit<DeliveryCompany, 'id' | 'createdAt' | 'zoneCosts'>;

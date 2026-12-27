import type { LocalizedText } from '../../shared/domain/localized-text.js';

export interface City {
  id: string;
  name: LocalizedText;
  sortOrder: number;
  isActive: boolean;
  createdAt: Date;
}

export interface Area {
  id: string;
  cityId: string;
  name: LocalizedText;
  /** Customer delivery fee in fils. */
  deliveryFee: number;
  isActive: boolean;
  createdAt: Date;
}

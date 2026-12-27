import type { LocalizedText } from '../../shared/domain/localized-text.js';

export interface Category {
  id: string;
  name: LocalizedText;
  description: LocalizedText;
  slug: string;
  imageId?: string;
  sortOrder: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

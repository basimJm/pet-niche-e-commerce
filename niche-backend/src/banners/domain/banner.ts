import type { LocalizedText } from '../../shared/domain/localized-text.js';

export interface Banner {
  id: string;
  title: LocalizedText;
  subtitle: LocalizedText | null;
  imageId: string;
  /** Call-to-action button; label and link are given together or not at all. */
  ctaLabel: LocalizedText | null;
  ctaLink: string | null;
  sortOrder: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export type BannerInput = Omit<Banner, 'id' | 'createdAt' | 'updatedAt'>;

import { z } from 'zod';
import { Id, IsoDateTime, LocalizedText, MediaView } from '../../shared/swagger/common-schemas.js';

export const AdminBanner = z
  .strictObject({
    id: Id,
    title: LocalizedText,
    subtitle: LocalizedText.nullable(),
    imageId: Id,
    image: MediaView.nullable(),
    ctaLabel: LocalizedText.nullable(),
    ctaLink: z.string().nullable(),
    sortOrder: z.number().int(),
    isActive: z.boolean(),
    createdAt: IsoDateTime,
    updatedAt: IsoDateTime,
  })
  .meta({ id: 'AdminBanner' });

export const AdminBannerDeleted = z.strictObject({ id: Id, deleted: z.literal(true) }).meta({ id: 'AdminBannerDeleted' });

export const AdminPage = z
  .strictObject({
    slug: z.enum(['contact', 'about', 'faq', 'shipping-policy', 'return-policy', 'privacy', 'terms']),
    title: LocalizedText,
    content: LocalizedText,
    isPublished: z.boolean(),
    exists: z.boolean(),
    updatedAt: IsoDateTime.nullable(),
  })
  .meta({ id: 'AdminPage' });

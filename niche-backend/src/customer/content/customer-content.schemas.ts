import { z } from 'zod';
import { Id, IsoDateTime, LocalizedText, MediaView } from '../../shared/swagger/common-schemas.js';

export const CustomerBanner = z
  .strictObject({
    id: Id,
    title: LocalizedText,
    subtitle: LocalizedText.nullable(),
    image: MediaView.nullable(),
    ctaLabel: LocalizedText.nullable(),
    ctaLink: z.string().nullable(),
  })
  .meta({ id: 'CustomerBanner' });

export const CustomerPageLink = z.strictObject({ slug: z.string(), title: LocalizedText }).meta({ id: 'CustomerPageLink' });

export const CustomerPage = z
  .strictObject({ slug: z.string(), title: LocalizedText, content: LocalizedText, updatedAt: IsoDateTime.nullable() })
  .meta({ id: 'CustomerPage' });

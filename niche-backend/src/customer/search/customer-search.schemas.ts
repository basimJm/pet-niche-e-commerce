import { z } from 'zod';
import { Id, IsoDateTime, LocalizedText } from '../../shared/swagger/common-schemas.js';

export const CustomerSearchSuggestion = z
  .strictObject({ id: Id, slug: z.string(), name: LocalizedText })
  .meta({ id: 'CustomerSearchSuggestion' });

export const CustomerRecentSearch = z
  .strictObject({ id: Id, query: z.string(), searchedAt: IsoDateTime })
  .meta({ id: 'CustomerRecentSearch' });

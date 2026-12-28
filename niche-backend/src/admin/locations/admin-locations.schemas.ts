import { z } from 'zod';
import { Id, IsoDateTime, LocalizedText, Money } from '../../shared/swagger/common-schemas.js';

export const AdminCity = z
  .strictObject({ id: Id, name: LocalizedText, sortOrder: z.number().int(), isActive: z.boolean(), createdAt: IsoDateTime })
  .meta({ id: 'AdminCity' });

export const AdminArea = z
  .strictObject({ id: Id, cityId: Id, name: LocalizedText, deliveryFee: Money, isActive: z.boolean(), createdAt: IsoDateTime })
  .meta({ id: 'AdminArea' });

import { z } from 'zod';
import { Id, IsoDateTime, LocalizedText } from '../../shared/swagger/common-schemas.js';

export const AdminNotificationBroadcast = z
  .strictObject({
    id: Id,
    title: LocalizedText,
    body: LocalizedText,
    data: z.record(z.string(), z.string()),
    status: z.enum(['pending', 'sending', 'sent']),
    delivered: z.number().int(),
    createdAt: IsoDateTime,
    completedAt: IsoDateTime.nullable(),
  })
  .meta({ id: 'AdminNotificationBroadcast' });

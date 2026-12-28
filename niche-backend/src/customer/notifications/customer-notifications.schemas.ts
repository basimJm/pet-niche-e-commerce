import { z } from 'zod';
import { Id, IsoDateTime, LocalizedText } from '../../shared/swagger/common-schemas.js';

export const CustomerNotification = z
  .strictObject({
    id: Id,
    type: z.string(),
    title: LocalizedText,
    body: LocalizedText,
    data: z.record(z.string(), z.string()),
    read: z.boolean(),
    createdAt: IsoDateTime,
  })
  .meta({ id: 'CustomerNotification' });

export const CustomerUnreadCount = z.strictObject({ unread: z.number().int() }).meta({ id: 'CustomerUnreadCount' });
export const CustomerNotificationsMarked = z.strictObject({ updated: z.number().int() }).meta({ id: 'CustomerNotificationsMarked' });
export const CustomerNotificationRead = z.strictObject({ id: Id, read: z.literal(true) }).meta({ id: 'CustomerNotificationRead' });

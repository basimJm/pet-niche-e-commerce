import { z } from 'zod';
import { Id, IsoDateTime } from '../../shared/swagger/common-schemas.js';

export const AdminOutboxFailedEvent = z
  .strictObject({
    id: Id,
    type: z.string(),
    aggregateId: z.string(),
    attempts: z.number().int(),
    lastError: z.string().nullable(),
    failedAt: IsoDateTime,
    createdAt: IsoDateTime,
  })
  .meta({ id: 'AdminOutboxFailedEvent' });

export const AdminOutboxRetryResult = z.strictObject({ retried: z.number().int() }).meta({ id: 'AdminOutboxRetryResult' });

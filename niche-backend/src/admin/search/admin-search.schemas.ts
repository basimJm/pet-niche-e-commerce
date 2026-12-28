import { z } from 'zod';
import { IsoDateTime } from '../../shared/swagger/common-schemas.js';

export const AdminSearchReconcileResult = z
  .strictObject({
    at: IsoDateTime,
    missing: z.number().int(),
    outdated: z.number().int(),
    extra: z.number().int(),
    fixed: z.number().int(),
  })
  .meta({ id: 'AdminSearchReconcileResult' });

const SyncStatus = z
  .strictObject({
    status: z.enum(['ok', 'degraded']),
    engine: z.enum(['up', 'down']),
    pendingEvents: z.number().int(),
    inFlightEvents: z.number().int(),
    failedEvents: z.number().int(),
    oldestUnprocessedSeconds: z.number(),
    lagWarnSeconds: z.number(),
    lastReconcile: AdminSearchReconcileResult.nullable(),
  })
  .meta({ id: 'AdminSearchSyncStatus' });

export const AdminSearchStatus = z
  .strictObject({
    engine: z.enum(['up', 'down']),
    collection: z.string().nullable(),
    indexedDocuments: z.number().int().nullable(),
    publishedProducts: z.number().int(),
    inSync: z.boolean(),
    sync: SyncStatus,
  })
  .meta({ id: 'AdminSearchStatus' });

export const AdminSearchReindexJob = z
  .strictObject({ jobId: z.union([z.string(), z.number()]).optional(), status: z.literal('queued') })
  .meta({ id: 'AdminSearchReindexJob' });

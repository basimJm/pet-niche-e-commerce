import { z } from 'zod';
import { Id, IsoDateTime } from '../../shared/swagger/common-schemas.js';

const extra = { attached: z.boolean(), createdAt: IsoDateTime };

export const AdminMedia = z
  .discriminatedUnion('kind', [
    z.strictObject({
      id: Id,
      kind: z.literal('image'),
      width: z.number().int().nullable(),
      height: z.number().int().nullable(),
      urls: z.record(z.string(), z.string()),
      ...extra,
    }),
    z.strictObject({ id: Id, kind: z.literal('video'), url: z.string(), ...extra }),
  ])
  .meta({ id: 'AdminMedia' });

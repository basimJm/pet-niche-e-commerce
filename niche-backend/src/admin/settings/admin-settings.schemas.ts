import { z } from 'zod';
import { IsoDateTime } from '../../shared/swagger/common-schemas.js';

export const AdminSetting = z
  .strictObject({
    key: z.string(),
    value: z.number().int(),
    default: z.number().int(),
    min: z.number().int(),
    max: z.number().int(),
    description: z.string(),
    updatedAt: IsoDateTime.nullable(),
  })
  .meta({ id: 'AdminSetting' });

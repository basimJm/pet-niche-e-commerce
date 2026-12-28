import { z } from 'zod';
import { Id, IsoDateTime } from '../../shared/swagger/common-schemas.js';

export const CustomerProfile = z
  .strictObject({ id: Id, phone: z.string(), firstName: z.string(), lastName: z.string(), createdAt: IsoDateTime })
  .meta({ id: 'CustomerProfile' });

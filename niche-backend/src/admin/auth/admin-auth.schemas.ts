import { z } from 'zod';
import { Id } from '../../shared/swagger/common-schemas.js';

export const AdminAuthProfile = z
  .strictObject({ id: Id, email: z.string(), name: z.string(), role: z.enum(['owner']) })
  .meta({ id: 'AdminAuthProfile' });

export const AdminAuthTokens = z
  .strictObject({ accessToken: z.string(), tokenType: z.literal('Bearer'), expiresIn: z.number().int() })
  .meta({ id: 'AdminAuthTokens' });

export const AdminAuthLogin = AdminAuthTokens.extend({ admin: AdminAuthProfile }).strict().meta({ id: 'AdminAuthLogin' });

export const AdminAuthLoggedOut = z.strictObject({ loggedOut: z.literal(true) }).meta({ id: 'AdminAuthLoggedOut' });

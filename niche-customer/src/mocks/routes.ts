import type { MockRoute } from '@niche/api-client/mocks';
import { addressRoutes } from './routes/addresses';
import { authRoutes } from './routes/auth';
import { catalogRoutes } from './routes/catalog';
import { shopRoutes } from './routes/shop';

/** Customer API mock routes. Static paths come before `:param` paths; the PUT review summary lives with the list. */
export const customerRoutes = (): MockRoute[] => [...catalogRoutes(), ...authRoutes(), ...addressRoutes(), ...shopRoutes()];

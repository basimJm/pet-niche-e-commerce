import { z } from 'zod';

export const CustomerWishlistSaved = z.strictObject({ saved: z.literal(true) }).meta({ id: 'CustomerWishlistSaved' });
export const CustomerWishlistRemoved = z.strictObject({ removed: z.literal(true) }).meta({ id: 'CustomerWishlistRemoved' });

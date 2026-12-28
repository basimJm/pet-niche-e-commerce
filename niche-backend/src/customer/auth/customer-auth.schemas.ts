import { z } from 'zod';
import { CustomerProfile } from '../account/customer-account.schemas.js';

export const CustomerOtpRequested = z
  .strictObject({ resendAfterSeconds: z.number().int(), expiresInSeconds: z.number().int() })
  .meta({ id: 'CustomerOtpRequested' });

export const CustomerAccessToken = z
  .strictObject({ accessToken: z.string(), tokenType: z.literal('Bearer'), expiresIn: z.number().int() })
  .meta({ id: 'CustomerAccessToken', description: 'The refresh token is only ever set as an HttpOnly cookie.' });

export const CustomerSignedIn = CustomerAccessToken.extend({ customer: CustomerProfile })
  .strict()
  .meta({ id: 'CustomerSignedIn' });

export const CustomerNeedsRegistration = z
  .strictObject({ isNewUser: z.literal(true), registrationToken: z.string(), registrationExpiresIn: z.number().int() })
  .meta({ id: 'CustomerNeedsRegistration' });

export const CustomerOtpVerified = z
  .union([
    CustomerNeedsRegistration,
    CustomerAccessToken.extend({ isNewUser: z.literal(false), customer: CustomerProfile }).strict(),
  ])
  .meta({ id: 'CustomerOtpVerified', description: 'Existing customers are signed in; new ones receive a registrationToken.' });

export const CustomerLoggedOut = z.strictObject({ loggedOut: z.literal(true) }).meta({ id: 'CustomerLoggedOut' });

import { resetBrowserApi } from '../src/infrastructure/http';
import { createBrowserServices } from '../src/infrastructure/browser-services';
import { forgetCookies } from './setup';

export const BACKEND_URL = process.env.BACKEND_URL;
export const PHONE = process.env.CUSTOMER_PHONE ?? '+962799000003';
export const OTP = '123456';

/** A fresh tab: new in-memory session, no cookies. */
export function newTab() {
  forgetCookies();
  resetBrowserApi();
  return createBrowserServices('en');
}

/** The backend spaces OTP requests (1 s on the dev instances); wait and ask again. */
export async function requestCode(services: ReturnType<typeof createBrowserServices>, phone: string) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await services.auth.requestOtp(phone);
    } catch (error) {
      if (attempt >= 4) throw error;
      await new Promise((resolve) => setTimeout(resolve, 1200));
    }
  }
}

export async function signedInTab(phone = PHONE) {
  const services = newTab();
  await requestCode(services, phone);
  const result = await services.auth.verifyOtp(phone, OTP);
  if (result.isNewUser) throw new Error(`${phone} is not a seeded customer`);
  return { services, customer: result.customer };
}

/** A page reload: the in-memory token is gone, the refresh cookie stays. */
export function reload() {
  resetBrowserApi();
  return createBrowserServices('en');
}

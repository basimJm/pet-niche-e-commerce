import { parsePhoneNumberFromString, type CountryCode } from 'libphonenumber-js';

/** Normalizes user input to E.164 (`+962791234567`), or returns undefined if it is not a valid number. */
export function normalizePhone(input: string, defaultCountry: string): string | undefined {
  const parsed = parsePhoneNumberFromString(input.trim(), defaultCountry as CountryCode);
  return parsed?.isValid() ? parsed.number : undefined;
}

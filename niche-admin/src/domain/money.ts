/** Money is integer fils; this is the factor @niche/core formatMoney divides by. */
export const FILS_PER_UNIT = 1000;

/** Parses what an admin types ("12.5") into integer fils; null when it is not a number. */
export function parseMoney(text: string): number | null {
  const value = Number(text.trim());
  return text.trim() === '' || !Number.isFinite(value) ? null : Math.round(value * FILS_PER_UNIT);
}

/** Text for a money input: fils to a plain decimal with the configured number of digits. */
export const moneyInput = (fils: number, fractionDigits: number): string => (fils / FILS_PER_UNIT).toFixed(fractionDigits);

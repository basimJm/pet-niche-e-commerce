const DIACRITICS = /[\u064B-\u065F\u0670\u0640]/g;
const ARABIC_INDIC_DIGITS = /[\u0660-\u0669\u06F0-\u06F9]/g;

/**
 * Folds spelling variants so a customer who writes "محفظة" finds "محفظه": removes diacritics and
 * tatweel, unifies the alef forms, ya and ta marbuta, and maps Arabic-Indic digits to ASCII.
 * The same function runs on indexed text and on queries.
 */
export function normalizeText(input: string): string {
  return input
    .normalize('NFKC')
    .replace(DIACRITICS, '')
    .replace(/[\u0622\u0623\u0625\u0671]/g, '\u0627')
    .replace(/\u0649/g, '\u064A')
    .replace(/\u0629/g, '\u0647')
    .replace(ARABIC_INDIC_DIGITS, (d) => String(d.charCodeAt(0) & 0xf))
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

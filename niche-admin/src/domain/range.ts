const DAY_MS = 86_400_000;
const isoDay = (date: Date): string => date.toISOString().slice(0, 10);

export interface DateRange {
  from: string;
  to: string;
}

/** The last `days` days ending today (both ends inclusive), as YYYY-MM-DD. */
export const recentRange = (now: Date, days: number): DateRange => ({ from: isoDay(new Date(now.getTime() - (days - 1) * DAY_MS)), to: isoDay(now) });

export const rangeIsValid = (range: DateRange): boolean => range.from !== '' && range.to !== '' && range.from <= range.to;

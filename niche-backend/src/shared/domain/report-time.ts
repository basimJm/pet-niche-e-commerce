export type Bucket = 'day' | 'week' | 'month';

const DAY_MS = 86_400_000;

const partsOf = (instant: Date, timeZone: string) => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(instant);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return { year: get('year'), month: get('month'), day: get('day') };
};

const pad = (n: number) => String(n).padStart(2, '0');

/** Calendar date (`YYYY-MM-DD`) of an instant in the given time zone. */
export function localDate(instant: Date, timeZone: string): string {
  const { year, month, day } = partsOf(instant, timeZone);
  return `${year}-${pad(month)}-${pad(day)}`;
}

function offsetMs(instant: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(instant);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return asUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

/** The UTC instant at which the given local calendar day (`YYYY-MM-DD`) starts in the time zone. */
export function zonedDayStart(date: string, timeZone: string): Date {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  const guess = Date.UTC(year, month - 1, day);
  const first = guess - offsetMs(new Date(guess), timeZone);
  return new Date(guess - offsetMs(new Date(first), timeZone));
}

/** First local day of the bucket that contains the instant: the day itself, its Monday, or the 1st of its month. */
export function bucketKey(instant: Date, bucket: Bucket, timeZone: string): string {
  const date = localDate(instant, timeZone);
  if (bucket === 'day') return date;
  if (bucket === 'month') return `${date.slice(0, 7)}-01`;
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  const start = Date.UTC(year, month - 1, day);
  const weekday = new Date(start).getUTCDay();
  const monday = start - ((weekday + 6) % 7) * DAY_MS;
  return new Date(monday).toISOString().slice(0, 10);
}

/** Half-open range [from, to): `to` is the start of the day after the inclusive end day. */
export function dayRange(from: string, to: string, timeZone: string): { from: Date; to: Date } {
  const [year, month, day] = to.split('-').map(Number) as [number, number, number];
  const nextDay = new Date(Date.UTC(year, month - 1, day) + DAY_MS).toISOString().slice(0, 10);
  return { from: zonedDayStart(from, timeZone), to: zonedDayStart(nextDay, timeZone) };
}

/** Every bucket key between the two instants (end exclusive), so empty periods can be reported as zero. */
export function bucketKeys(from: Date, to: Date, bucket: Bucket, timeZone: string): string[] {
  const keys: string[] = [];
  const last = bucketKey(new Date(Math.max(from.getTime(), to.getTime() - 1)), bucket, timeZone);
  let key = bucketKey(from, bucket, timeZone);
  while (key <= last) {
    keys.push(key);
    const [year, month, day] = key.split('-').map(Number) as [number, number, number];
    const next = bucket === 'month' ? Date.UTC(year, month, 1) : Date.UTC(year, month - 1, day) + (bucket === 'week' ? 7 : 1) * DAY_MS;
    key = new Date(next).toISOString().slice(0, 10);
  }
  return keys;
}

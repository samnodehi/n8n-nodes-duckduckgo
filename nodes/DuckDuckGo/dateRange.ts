/**
 * The custom date range of Web Search. DuckDuckGo's HTML page takes it in the
 * same `df` field as the fixed periods, as `2019-03-01..2019-03-31`.
 */

/** A `df` value that is a range, as buildDateRange makes it. */
export const DATE_RANGE = /^\d{4}-\d{2}-\d{2}\.\.\d{4}-\d{2}-\d{2}$/;

const isEmpty = (value: unknown) => value === undefined || value === null || String(value).trim() === '';

/**
 * The calendar day a value names, as it is written: the day of a date with a
 * time is not moved to another time zone. Undefined when it names none.
 */
function toDay(value: unknown): string | undefined {
  const text = value instanceof Date && !Number.isNaN(value.getTime()) ? value.toISOString() : String(value).trim();
  const day = text.match(/^(\d{4}-\d{2}-\d{2})(?:$|[T ])/)?.[1];
  if (!day) return undefined;
  // Date accepts 2023-02-30 and moves it to March, so the day must come back the same
  const parsed = new Date(`${day}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(day) ? day : undefined;
}

/**
 * The range from the From Date and To Date options; an empty To Date is today.
 *
 * @throws Error that names the wrong field. A date that cannot be used must not
 *   lead to a search without the limit that looks like one with it.
 */
export function buildDateRange(from: unknown, to: unknown, now: Date = new Date()): string {
  if (isEmpty(from)) {
    throw new Error('Time Period is Custom Range, but From Date is empty');
  }
  const read = (name: string, value: unknown): string => {
    const day = toDay(value);
    if (!day) throw new Error(`Invalid ${name} "${String(value).slice(0, 40)}": use a date such as 2026-01-31`);
    return day;
  };
  const first = read('From Date', from);
  let last: string;
  if (isEmpty(to)) {
    last = now.toISOString().slice(0, 10);
    // East of Greenwich the new day begins before it does in UTC: "from today" must work then too
    const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    if (first === tomorrow) last = first;
  } else {
    last = read('To Date', to);
  }
  if (first > last) {
    throw new Error(`From Date ${first} is after To Date ${last}`);
  }
  return `${first}..${last}`;
}

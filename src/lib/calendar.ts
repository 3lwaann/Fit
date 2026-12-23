// Date math for the date picker. Dates are plain "yyyy-mm-dd" text, so time zones can't shift them.

import { addDays } from "./board";

/** The 42 days shown for a month ("2027-01"), from the Sunday on or before the 1st. */
export function monthDays(month: string): string[] {
  const first = `${month}-01`;
  const start = addDays(first, -new Date(`${first}T00:00:00Z`).getUTCDay());
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}

/** The same day some months away, or the last day when that month is shorter. */
export function addMonths(date: string, n: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const last = new Date(Date.UTC(y, m + n, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10);
}

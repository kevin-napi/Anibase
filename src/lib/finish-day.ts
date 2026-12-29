/** Days someone finished something on, as YYYY-MM-DD. */

const DAY_MS = 86_400_000;
/** Nothing here is older than anime itself. */
export const FIRST_YEAR = 1917;

const pad = (value: number) => String(value).padStart(2, "0");

/** The day it is for whoever's device this runs on. */
export const localDay = (date: Date): string =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

const utcDay = (time: number) => new Date(time).toISOString().slice(0, 10);

/** It can be tomorrow already for people east of us. */
export const lastDay = (now = Date.now()): string => utcDay(now + DAY_MS);

/** Checks a day from the browser or a file: a real one, and not in the future. */
export function parseDay(value: unknown, now = Date.now()): string | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }
  const time = Date.parse(value);
  // JavaScript takes February 31 for a day in March.
  if (Number.isNaN(time) || utcDay(time) !== value) return null;
  return Number(value.slice(0, 4)) >= FIRST_YEAR && value <= lastDay(now)
    ? value
    : null;
}

/**
 * The day something is finished on when it's finished now. Only the browser knows
 * what day it is there, but it can't be more than one off from ours.
 */
export function finishDay(value: unknown, now = Date.now()): string {
  const day = parseDay(value, now);
  return day && day >= utcDay(now - DAY_MS) ? day : utcDay(now);
}

/**
 * Other sites let people leave out the day or month. The month is enough to know
 * for a recap, and becomes its first day.
 */
export function partialDay(
  year: number | null | undefined,
  month: number | null | undefined,
  day: number | null | undefined,
  now = Date.now(),
): string | null {
  return year && month
    ? parseDay(`${year}-${pad(month)}-${pad(day || 1)}`, now)
    : null;
}

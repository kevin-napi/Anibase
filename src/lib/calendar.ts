import type { Airing } from "./types";

export type CalendarDay = {
  /** YYYY-MM-DD in the viewer's time zone. */
  key: string;
  weekday: string;
  date: string;
  airings: Airing[];
};

/** The next seven days, starting today, as seen from a time zone. */
export function weekOf(
  airings: Airing[],
  timeZone: string,
  now: number,
): CalendarDay[] {
  const parts = (options: Intl.DateTimeFormatOptions, locale = "en-US") =>
    new Intl.DateTimeFormat(locale, { timeZone, ...options });
  // Canada's English format happens to be YYYY-MM-DD.
  const key = parts({}, "en-CA");
  const weekday = parts({ weekday: "long" });
  const date = parts({ month: "long", day: "numeric" });

  const days = new Map<string, CalendarDay>();
  for (let hour = 0; days.size < 7; hour += 12) {
    const moment = now + hour * 3_600_000;
    const dayKey = key.format(moment);
    if (days.has(dayKey)) continue;
    days.set(dayKey, {
      key: dayKey,
      weekday: days.size === 0 ? "Today" : weekday.format(moment),
      date: date.format(moment),
      airings: [],
    });
  }
  for (const airing of airings) {
    days.get(key.format(airing.airingAt * 1000))?.airings.push(airing);
  }
  return [...days.values()];
}

/** Whole UTC days around the week, so every time zone is covered. */
export function scheduleRange(now: Date): { from: number; to: number } {
  const today = Math.floor(now.getTime() / 86_400_000);
  return { from: (today - 1) * 86_400, to: (today + 9) * 86_400 };
}

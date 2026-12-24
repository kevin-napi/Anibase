import { THEME_SCRIPT } from "./theme.ts";

type Day = [month: number, day: number];

/** When the site dresses up, both days included. */
export const HOLIDAYS: { id: string; from: Day; to: Day }[] = [
  { id: "newyear", from: [12, 31], to: [1, 3] },
  { id: "valentine", from: [2, 7], to: [2, 14] },
  { id: "sakura", from: [3, 20], to: [4, 10] },
  { id: "tanabata", from: [7, 1], to: [7, 7] },
  { id: "halloween", from: [10, 18], to: [10, 31] },
  { id: "christmas", from: [12, 1], to: [12, 30] },
];

// As numbers such as 1231, which can be compared.
const RANGES = HOLIDAYS.map(({ id, from, to }) => [
  id,
  from[0] * 100 + from[1],
  to[0] * 100 + to[1],
]);

/**
 * Runs before the page first paints and dresses the site up, by the visitor's
 * own clock. Pages are the same all year this way, so they stay as quick, and
 * `xmas:`, `halloween:` and so on in a class name do the rest.
 */
export const HOLIDAY_SCRIPT = `{const d=new Date(),n=d.getMonth()*100+100+d.getDate(),h=${JSON.stringify(RANGES)}.find(([,a,b])=>a>b?n>=a||n<=b:n>=a&&n<=b);if(h)document.documentElement.dataset.holiday=h[0]}`;

/** All that runs before the first paint. */
export const HEAD_SCRIPT = `${THEME_SCRIPT};${HOLIDAY_SCRIPT}`;

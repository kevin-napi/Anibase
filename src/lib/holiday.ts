import { THEME_SCRIPT } from "./theme.ts";

/**
 * Runs before the page first paints and dresses the site up from 1 December to
 * 1 January, by the visitor's own clock. Pages are the same all year this way,
 * so they stay as quick, and `xmas:` in a class name does the rest.
 */
export const HOLIDAY_SCRIPT = `{const d=new Date(),m=d.getMonth();if(m===11||(m===0&&d.getDate()===1))document.documentElement.dataset.holiday="christmas"}`;

/** All that runs before the first paint. */
export const HEAD_SCRIPT = `${THEME_SCRIPT};${HOLIDAY_SCRIPT}`;

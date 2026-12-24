/**
 * For the "sizes" of covers up to 120 pixels wide. The sharpest phones would
 * pick the largest size of those, three times as much to load, though the
 * middle one already looks sharp at that width.
 */
export const smallCover = (sizes: string) =>
  `(min-resolution: 2.5dppx) 65px, ${sizes}`;

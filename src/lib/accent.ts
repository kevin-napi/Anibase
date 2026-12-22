import type { CSSProperties } from "react";

/** The panel color from globals.css: the lightest background accents sit on. */
const PANEL = [0x17, 0x27, 0x2f];
const MIN_CONTRAST = 4.5; // WCAG AA for normal text

function luminance(rgb: number[]) {
  const [r, g, b] = rgb.map((channel) => {
    const c = channel / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * A cover's main color, lightened just enough to read as text on our dark
 * backgrounds and to carry dark text as a button. Null if there's no color.
 */
export function readableAccent(color: string | null): string | null {
  if (!color || !/^#[0-9a-f]{6}$/i.test(color)) return null;
  const rgb = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  const needed = MIN_CONTRAST * (luminance(PANEL) + 0.05) - 0.05;

  let result = rgb;
  for (let white = 0.05; luminance(result) < needed; white += 0.05) {
    result = rgb.map((c) => Math.round(c + (255 - c) * white));
  }
  return `#${result.map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

/** Recolors every accent inside an element to match an anime's cover. */
export function accentStyle(color: string | null): CSSProperties | undefined {
  const accent = readableAccent(color);
  return accent ? ({ "--color-accent": accent } as CSSProperties) : undefined;
}

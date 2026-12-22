"use client";

import { THEME_KEY } from "@/lib/theme";

function toggle() {
  const root = document.documentElement;
  const device = matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
  const next = (root.dataset.theme ?? device) === "dark" ? "light" : "dark";
  // Back in step with the device: follow it again from here on.
  if (next === device) delete root.dataset.theme;
  else root.dataset.theme = next;
  try {
    if (next === device) localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, next);
  } catch {
    // Storage is blocked, so the choice lasts until the page reloads.
  }
}

/** Turns day into night and back. CSS picks the icon, so nothing flickers. */
export function ThemeToggle() {
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label="Switch between light and dark"
      title="Switch between light and dark"
      className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-full bg-panel text-fg transition-transform hover:-rotate-12"
    >
      <svg viewBox="0 0 24 24" aria-hidden className="size-5 fill-current">
        <path
          className="dark:hidden"
          d="M20 14.2A8.5 8.5 0 0 1 9.8 4a8.5 8.5 0 1 0 10.2 10.2z"
        />
        <path
          className="hidden dark:block"
          d="M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM11 1h2v4h-2zM11 19h2v4h-2zM1 11h4v2H1zM19 11h4v2h-4zM3.5 4.9l1.4-1.4 2.9 2.9-1.4 1.4zM16.2 17.6l1.4-1.4 2.9 2.9-1.4 1.4zM16.2 6.4l2.9-2.9 1.4 1.4-2.9 2.9zM3.5 19.1l2.9-2.9 1.4 1.4-2.9 2.9z"
        />
      </svg>
    </button>
  );
}

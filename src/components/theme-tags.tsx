import Link from "next/link";
import { THEME_LINES, themeHref, themesHref } from "@/lib/themes";
import type { MediaKind } from "@/lib/types";

const PER_LINE = 2;

/** A few themes from every line, as small tags. */
export function ThemeTags({ kind }: { kind: MediaKind }) {
  return (
    <section
      aria-labelledby="themes"
      className="mx-auto max-w-7xl px-4 sm:px-6"
    >
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-6">
        <h2
          id="themes"
          className="font-display text-2xl font-extrabold sm:text-3xl"
        >
          Smaller stops: themes
        </h2>
        <Link
          href={themesHref(kind)}
          className="font-semibold underline hover:text-accent-ink"
        >
          See all themes
        </Link>
      </div>
      <ul className="flex flex-wrap gap-2.5">
        {THEME_LINES.flatMap(({ tint, themes }) =>
          themes.slice(0, PER_LINE).map(({ slug, name }) => (
            <li key={slug} data-tint={tint}>
              <Link
                href={themeHref(kind, slug)}
                className="flex items-center gap-2 rounded-full bg-panel py-2 pr-4 pl-2.5 font-semibold shadow-[0_3px_0_var(--color-line)] transition-colors hover:bg-(--tint) hover:text-ink"
              >
                <span
                  aria-hidden
                  className="size-4 rounded-full border-4 border-(--tint) bg-white"
                />
                {name}
              </Link>
            </li>
          )),
        )}
      </ul>
    </section>
  );
}

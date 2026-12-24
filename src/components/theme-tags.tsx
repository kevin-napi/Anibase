import { featuredThemes, themeHref, themesHref } from "@/lib/themes";
import type { MediaKind } from "@/lib/types";
import Link from "./quiet-link";

/** A few themes from every line, as small tags in even rows. */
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
      <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-6">
        {featuredThemes().map(({ slug, name, tint }) => (
          <li key={slug} data-tint={tint}>
            <Link
              href={themeHref(kind, slug)}
              className="flex h-full items-center gap-2 rounded-full bg-panel py-2 pr-3 pl-2.5 text-sm leading-tight font-semibold shadow-[0_3px_0_var(--color-line)] transition-colors hover:bg-(--tint) hover:text-ink sm:text-base"
            >
              <span
                aria-hidden
                className="size-4 shrink-0 rounded-full border-4 border-(--tint) bg-white"
              />
              {name}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

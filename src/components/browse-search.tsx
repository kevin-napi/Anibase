"use client";

import Link from "next/link";
import { useState } from "react";
import { findStops } from "@/lib/browse-stops";
import { findHref, searchHref } from "@/lib/search";
import type { MediaKind } from "@/lib/types";
import { BoardIcon } from "./board-icon";
import { ENTER_ROW, EnterStub, ROW, SearchBox } from "./search-box";
import { useOnLeave } from "./use-on-leave";

/** What marks genres and themes on the rest of the page: a ticket or a stop. */
const MARKS = {
  Genre: "h-4 w-6 rounded-sm bg-(--tint)",
  Theme: "size-4 rounded-full border-4 border-(--tint) bg-white",
};

/**
 * Searches only anime or only manga. It suggests genres and themes, which we
 * know ourselves, but no titles: those would take a request to AniList for
 * every few letters, and its limit is for the whole site.
 */
export function BrowseSearch({ kind }: { kind: MediaKind }) {
  // Another key starts over, so that people come back to an empty box.
  const [visit, setVisit] = useState(0);
  useOnLeave(() => setVisit((it) => it + 1));
  const path = searchHref({}, kind);

  return (
    <SearchBox
      key={visit}
      action={path}
      name={`Only ${kind}`}
      label={`Search ${kind} by title, or find a genre or theme`}
      placeholder={`Search ${kind}`}
      // Above the tickets, which start on the clouds.
      className="z-1 w-full max-w-lg"
      formClassName="flex rounded-lg bg-panel shadow-[0_3px_0_var(--color-line)]"
      inputClassName="min-w-0 flex-1 rounded-l-lg px-4 py-2.5 -outline-offset-2!"
      after={
        <button className="cursor-pointer rounded-r-lg border-l-2 border-dashed border-ink/35 bg-accent px-4 font-semibold text-ink hover:bg-fg hover:text-page sm:px-5">
          Search
        </button>
      }
      // Leads to the full list, with its filters.
      canBeEmpty
      status={(query) => {
        const { length } = findStops(kind, query);
        return length === 0
          ? "No genre or theme matches"
          : `${length} ${length === 1 ? "suggestion" : "suggestions"}, use the down arrow`;
      }}
    >
      {(query, leave) =>
        query.trim() !== "" && (
          <ul className="space-y-1">
            <li>
              <Link
                href={findHref(query, path)}
                // The address changes with every letter.
                prefetch={false}
                onClick={leave}
                className={ENTER_ROW}
              >
                <BoardIcon board={kind} isSmall />
                <span className="min-w-0 flex-1 truncate py-2">
                  <b>{query.trim()}</b> in {kind} titles
                </span>
                <EnterStub />
              </Link>
            </li>
            {findStops(kind, query).map(({ value, label, tint, type }) => (
              <li key={value} data-tint={tint}>
                <Link
                  href={value}
                  prefetch={false}
                  onClick={leave}
                  className={ROW}
                >
                  {/* As wide as the icon above. */}
                  <span
                    aria-hidden
                    className="grid w-8 shrink-0 place-items-center"
                  >
                    <span className={MARKS[type]} />
                  </span>
                  <span className="min-w-0 flex-1 truncate py-2 font-semibold">
                    {label}
                  </span>
                  <span className="pr-3 text-sm text-muted">{type}</span>
                </Link>
              </li>
            ))}
          </ul>
        )
      }
    </SearchBox>
  );
}

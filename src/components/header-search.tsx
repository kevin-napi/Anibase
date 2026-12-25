"use client";

import Link from "next/link";
import { findHref, placeHref, PLACES } from "@/lib/search";
import { BoardIcon } from "./board-icon";
import { ENTER_ROW, EnterStub, ROW, SearchBox } from "./search-box";

/** How a sentence says them: "naruto in everything". */
const IN: Record<string, string> = {
  everything: "everything",
  forum: "the Forum",
};
const ALL = { id: "everything", label: "All", path: "/find" };

/**
 * The search box in the header. Its panel offers where to search. It doesn't
 * search while someone types: AniList's request limit is for the whole site.
 */
export function HeaderSearch() {
  return (
    <SearchBox
      action="/find"
      label="Search anime, manga, characters, voices, companies, the forum and users"
      placeholder="Search anime, characters, voices…"
      className="order-last w-full sm:order-none sm:w-auto sm:min-w-36 sm:flex-1 lg:max-w-104"
      inputClassName="w-full rounded-md bg-panel px-3 py-2"
    >
      {(query, leave) =>
        query.trim() === "" ? (
          <>
            <p className="px-2 pt-1 pb-2 text-sm text-muted">
              Or have a look around
            </p>
            <ul className="grid grid-cols-2 gap-1">
              {[
                { ...ALL, href: ALL.path },
                ...PLACES.map((place) => ({
                  ...place,
                  href: placeHref(place, ""),
                })),
              ].map(({ id, label, href }) => (
                <li key={id}>
                  <Link href={href} onClick={leave} className={ROW}>
                    <BoardIcon board={id} isSmall />
                    <span className="min-w-0 truncate py-2 font-semibold">
                      {label}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <ul className="space-y-1">
            {[ALL, ...PLACES].map(({ id, label, path }) => (
              <li key={id}>
                <Link
                  href={findHref(query, path)}
                  // The address changes with every letter.
                  prefetch={false}
                  onClick={leave}
                  className={id === ALL.id ? ENTER_ROW : ROW}
                >
                  <BoardIcon board={id} isSmall />
                  <span className="min-w-0 flex-1 truncate py-2">
                    <b>{query.trim()}</b> in {IN[id] ?? label}
                  </span>
                  {id === ALL.id && <EnterStub />}
                </Link>
              </li>
            ))}
          </ul>
        )
      }
    </SearchBox>
  );
}

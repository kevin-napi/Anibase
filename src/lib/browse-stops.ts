import { GENRE_TICKETS, type Tint } from "./browse";
import { matchOptions, type Option } from "./options";
import { searchHref } from "./search";
import { THEME_LINES, themeHref } from "./themes";
import type { MediaKind } from "./types";

/** A genre or theme that a browse page leads to. Its value is the address. */
export type BrowseStop = Option & { type: "Genre" | "Theme"; tint: Tint };

/** So that the last one isn't behind a phone's keyboard. */
const MAX_STOPS = 5;

const allStops = (kind: MediaKind): BrowseStop[] => [
  ...GENRE_TICKETS.map(({ genre, tint }) => ({
    type: "Genre" as const,
    value: searchHref({ genre }, kind),
    label: genre,
    tint,
  })),
  ...THEME_LINES.flatMap(({ tint, themes }) =>
    themes.map(({ slug, name, tag }) => ({
      type: "Theme" as const,
      value: themeHref(kind, slug),
      label: name,
      alias: tag, // AniList's own name finds it too, such as "Iyashikei".
      tint,
    })),
  ),
];

/** The genres and themes that fit what someone typed, best first. */
export const findStops = (kind: MediaKind, text: string): BrowseStop[] =>
  text.trim() ? matchOptions(allStops(kind), text).slice(0, MAX_STOPS) : [];

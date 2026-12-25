import { humanize } from "./format.ts";
import { MIN_TAG_FIT } from "./themes.ts";
import type { MediaDetail, MediaKind } from "./types";

type Link = MediaDetail["externalLinks"][number];

/** The two best places it holds, one for its score and one for its fans. */
export function bestRankings(
  rankings: MediaDetail["rankings"],
): { rank: number; what: string; when: string }[] {
  return (["RATED", "POPULAR"] as const).flatMap((type) => {
    const good = rankings.filter(
      (item) => item.type === type && item.rank <= 100,
    );
    const best =
      good.find((item) => item.allTime) ??
      good.find((item) => !item.season) ??
      good[0];
    if (!best) return [];
    const season = best.season
      ? best.season.charAt(0) + best.season.slice(1).toLowerCase()
      : null;
    return {
      rank: best.rank,
      what: type === "RATED" ? "Highest rated" : "Most popular",
      when: best.allTime
        ? "of all time"
        : `of ${[season, best.year].filter(Boolean).join(" ")}`,
    };
  });
}

const LANGUAGES = [null, "English", "Japanese"];

/**
 * Links that work, are safe to follow, and lead to pages in English or
 * Japanese. AniList's users add these.
 */
export function usefulLinks(links: Link[]): {
  watch: Link[];
  official: Link[];
} {
  const useful = links
    .filter(
      ({ url, language, isDisabled }) =>
        /^https?:\/\//i.test(url ?? "") &&
        LANGUAGES.includes(language) &&
        !isDisabled,
    )
    .toSorted(
      (a, b) => LANGUAGES.indexOf(a.language) - LANGUAGES.indexOf(b.language),
    );
  return {
    watch: useful.filter(({ type }) => type === "STREAMING"),
    official: useful.filter(({ type }) => type !== "STREAMING"),
  };
}

/** What tells a link apart from others to the same site: "Japanese". */
export function linkDetail(link: Link, links: Link[]): string | null {
  const same = links.filter(({ site }) => site === link.site);
  if (same.length < 2) return null;
  return link.notes || link.language;
}

const MAX_TAGS = 8;

/** What the story is about, without giving it away. */
export const storyTags = (tags: MediaDetail["tags"]) =>
  tags
    .filter(
      (tag) =>
        !tag.isMediaSpoiler &&
        !tag.isGeneralSpoiler &&
        !tag.isAdult &&
        tag.rank >= MIN_TAG_FIT,
    )
    .toSorted((a, b) => b.rank - a.rank)
    .slice(0, MAX_TAGS)
    .map(({ name }) => name);

type FuzzyDate = MediaDetail["startDate"];

function monthOf({ year, month }: FuzzyDate): string | null {
  if (!year) return null;
  if (!month) return String(year);
  const name = new Intl.DateTimeFormat("en-US", {
    month: "short",
    timeZone: "UTC",
  }).format(Date.UTC(2000, month - 1));
  return `${name} ${year}`;
}

/** What to call the dates below. */
export function runLabel(kind: MediaKind, status: string | null): string {
  const isUpcoming = status === "NOT_YET_RELEASED";
  if (kind === "anime") return isUpcoming ? "Airs" : "Aired";
  return isUpcoming ? "Starts" : "Ran";
}

/** "Sep 2023 – Mar 2024", or "Since Oct 1999" while it's running. */
export function runDates({
  startDate,
  endDate,
  status,
}: Pick<MediaDetail, "startDate" | "endDate" | "status">): string | null {
  const start = monthOf(startDate);
  const end = monthOf(endDate);
  if (!start) return null;
  if (end && end !== start) return `${start} – ${end}`;
  return status === "RELEASING" && !end ? `Since ${start}` : start;
}

/** What's left, like 5d 9h 13m. Seconds only matter in the last hour. */
export function countdown(airingAt: number, now: number): [number, string][] {
  const left = Math.max(0, airingAt - Math.floor(now / 1000));
  const days = Math.floor(left / 86_400);
  const hours = Math.floor(left / 3600) % 24;
  const minutes = Math.floor(left / 60) % 60;
  if (days)
    return [
      [days, "d"],
      [hours, "h"],
      [minutes, "m"],
    ];
  if (hours)
    return [
      [hours, "h"],
      [minutes, "m"],
    ];
  return [
    [minutes, "m"],
    [left % 60, "s"],
  ];
}

const WEEK = 7 * 86_400;

/** How much of the week before an episode is over, from 0 to 1. */
export const weekProgress = (airingAt: number, now: number): number =>
  Math.min(1, Math.max(0, 1 - (airingAt - now / 1000) / WEEK));

/** The id of its trailer on YouTube, if it has one there. */
export function youtubeTrailer(trailer: MediaDetail["trailer"]): string | null {
  const id = trailer?.site === "youtube" ? trailer.id : null;
  // It goes into an address.
  return id && /^[\w-]{1,20}$/.test(id) ? id : null;
}

type Relation = MediaDetail["relations"]["edges"][number];

const ADAPTATIONS = "Adaptations";

/** Related titles by section. The rest goes under "More". */
const SECTIONS = [
  { name: "Prequels and sequels", types: ["PREQUEL", "SEQUEL"] },
  { name: ADAPTATIONS, types: ["ADAPTATION", "SOURCE"] },
  {
    name: "Side stories and spin-offs",
    types: [
      "PARENT",
      "SIDE_STORY",
      "SPIN_OFF",
      "ALTERNATIVE",
      "SUMMARY",
      "COMPILATION",
      "CONTAINS",
    ],
  },
  { name: "More", types: [] },
];

export type RelationSection = { name: string; edges: Relation[] };

/**
 * What's related to an anime or manga, in sections and oldest first. Of the
 * adaptations, the best known one comes first.
 */
export function relationSections(edges: Relation[]): RelationSection[] {
  const known = SECTIONS.flatMap(({ types }) => types);
  const year = ({ node }: Relation) => node.startDate?.year ?? Infinity;
  const byAge = edges
    .filter(({ node }) => !node.isAdult)
    // Two without a year would give NaN.
    .toSorted((a, b) => (year(a) === year(b) ? 0 : year(a) - year(b)));
  return SECTIONS.flatMap(({ name, types }) => {
    const found =
      types.length > 0
        ? types.flatMap((type) =>
            byAge.filter(({ relationType }) => relationType === type),
          )
        : byAge.filter(({ relationType }) => !known.includes(relationType));
    if (name === ADAPTATIONS) {
      const fans = ({ node }: Relation) => node.popularity ?? 0;
      found.sort((a, b) => fans(b) - fans(a));
    }
    return found.length > 0 ? [{ name, edges: found }] : [];
  });
}

/** Such as "Sequel · TV · 2026". */
export function relationDetail({ node, relationType }: Relation): string {
  // "Adaptations" already says so above them.
  const type = ["ADAPTATION", "SOURCE"].includes(relationType)
    ? null
    : humanize(relationType);
  return [type, node.format && humanize(node.format), node.startDate?.year]
    .filter(Boolean)
    .join(" · ");
}

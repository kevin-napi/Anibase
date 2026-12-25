import type { Tint } from "./browse";
import type { MediaDetail, MediaKind } from "./types";

export type Theme = {
  /** In its address: /anime/themes/cooking. */
  slug: string;
  name: string;
  /** Exactly what AniList calls it. */
  tag: string;
  about: string;
};

export type ThemeLine = { name: string; tint: Tint; themes: Theme[] };

/**
 * The themes, picked by hand from AniList's tags and grouped by type like stops
 * on train lines. The first one or two of each line are on the browse pages.
 * AniList lists its tags at https://anilist.co/search/anime under "Advanced
 * Genres & Tag Filters". Leave out the adult ones and those it marks as spoilers.
 */
export const THEME_LINES: ThemeLine[] = [
  {
    name: "Everyday life",
    tint: "slice-of-life",
    themes: [
      {
        slug: "cooking",
        name: "Cooking",
        tag: "Food",
        about: "Don't watch or read these hungry",
      },
      {
        slug: "cozy",
        name: "Cozy and calm",
        tag: "Iyashikei",
        about: "Gentle stories to unwind with",
      },
      {
        slug: "countryside",
        name: "Country life",
        tag: "Rural",
        about: "Far away from the big city",
      },
      {
        slug: "work",
        name: "On the job",
        tag: "Work",
        about: "Offices, shops and stranger workplaces",
      },
    ],
  },
  {
    name: "Matters of the heart",
    tint: "romance",
    themes: [
      {
        slug: "found-family",
        name: "Found family",
        tag: "Found Family",
        about: "Strangers who become a home",
      },
      {
        slug: "love-triangles",
        name: "Love triangles",
        tag: "Love Triangle",
        about: "Three hearts, two happy endings at most",
      },
      {
        slug: "fake-couples",
        name: "Fake couples",
        tag: "Fake Relationship",
        about: "It's only pretend, they say",
      },
      {
        slug: "girls-love",
        name: "Girls' love",
        tag: "Yuri",
        about: "Romance between women",
      },
      {
        slug: "boys-love",
        name: "Boys' love",
        tag: "Boys' Love",
        about: "Romance between men",
      },
    ],
  },
  {
    name: "School and stage",
    tint: "music",
    themes: [
      {
        slug: "bands",
        name: "Bands",
        tag: "Band",
        about: "Loud guitars and louder feelings",
      },
      {
        slug: "school-clubs",
        name: "School clubs",
        tag: "School Club",
        about: "What happens after the last bell",
      },
      {
        slug: "delinquents",
        name: "Delinquents",
        tag: "Delinquents",
        about: "Tough kids, often with soft hearts",
      },
      {
        slug: "idols",
        name: "Idols",
        tag: "Idol",
        about: "Life under the stage lights",
      },
      {
        slug: "artists",
        name: "Artists",
        tag: "Drawing",
        about: "People who draw, paint and never sleep",
      },
    ],
  },
  {
    name: "Other worlds",
    tint: "fantasy",
    themes: [
      {
        slug: "isekai",
        name: "Isekai",
        tag: "Isekai",
        about: "Waking up in another world",
      },
      {
        slug: "time-loops",
        name: "Time loops",
        tag: "Time Loop",
        about: "The same day, again and again",
      },
      {
        slug: "dungeons",
        name: "Dungeons",
        tag: "Dungeon",
        about: "One more floor down",
      },
      {
        slug: "virtual-worlds",
        name: "Virtual worlds",
        tag: "Virtual World",
        about: "Living inside the game",
      },
    ],
  },
  {
    name: "The future",
    tint: "sci-fi",
    themes: [
      { slug: "space", name: "Space", tag: "Space", about: "Among the stars" },
      {
        slug: "cyberpunk",
        name: "Cyberpunk",
        tag: "Cyberpunk",
        about: "Neon, chrome and big companies",
      },
      {
        slug: "after-the-end",
        name: "After the end",
        tag: "Post-Apocalyptic",
        about: "The world is over, life goes on",
      },
      {
        slug: "robots",
        name: "Robots",
        tag: "Robots",
        about: "Machines with a mind, or a pilot",
      },
    ],
  },
  {
    name: "Strange creatures",
    tint: "psychological",
    themes: [
      {
        slug: "vampires",
        name: "Vampires",
        tag: "Vampire",
        about: "Up all night",
      },
      {
        slug: "spirits",
        name: "Yokai and spirits",
        tag: "Youkai",
        about: "Creatures from Japanese folklore",
      },
      {
        slug: "dragons",
        name: "Dragons",
        tag: "Dragons",
        about: "To fight, ride or live with",
      },
      {
        slug: "witches",
        name: "Witches",
        tag: "Witch",
        about: "Brooms, spells and pointy hats",
      },
    ],
  },
  {
    name: "Danger ahead",
    tint: "thriller",
    themes: [
      {
        slug: "detectives",
        name: "Detectives",
        tag: "Detective",
        about: "Somebody has to solve it",
      },
      {
        slug: "samurai",
        name: "Samurai",
        tag: "Samurai",
        about: "Swords, honor and trouble with both",
      },
      {
        slug: "spies",
        name: "Spies",
        tag: "Espionage",
        about: "Nobody is who they say",
      },
      {
        slug: "assassins",
        name: "Assassins",
        tag: "Assassins",
        about: "Killers, retired or not",
      },
    ],
  },
];

export const THEMES: Theme[] = THEME_LINES.flatMap(({ themes }) => themes);

/** Fills whole rows of 2, 3 and 6. */
export const FEATURED_COUNT = 12;

/**
 * The themes on the browse pages: as many from every line as fit, and one more
 * from the first lines. They stay with their line, so colors are together.
 */
export function featuredThemes(): (Theme & { tint: Tint })[] {
  const each = Math.floor(FEATURED_COUNT / THEME_LINES.length);
  const extra = FEATURED_COUNT % THEME_LINES.length;
  return THEME_LINES.flatMap(({ tint, themes }, i) =>
    themes
      .slice(0, i < extra ? each + 1 : each)
      .map((theme) => ({ ...theme, tint })),
  );
}

/** How well a tag has to fit, in percent. K-ON! is 65% about food. */
export const MIN_FIT = 75;
/** For tags that aren't one of our themes, and those on a title's page. */
export const MIN_TAG_FIT = 60;

export const themesHref = (kind: MediaKind) => `/${kind}/themes`;
export function themeHref(kind: MediaKind, slug: string, page = 1, q = "") {
  const params = new URLSearchParams({
    ...(q && { q }),
    ...(page > 1 && { page: String(page) }),
  });
  return `/${kind}/themes/${slug}${params.size > 0 ? `?${params}` : ""}`;
}

export type ThemeStop = {
  theme: Theme;
  line: ThemeLine;
  previous?: Theme;
  next?: Theme;
};

/** A theme from an address, with its neighbors on the same line. */
export function findStop(slug: string): ThemeStop | null {
  for (const line of THEME_LINES) {
    const index = line.themes.findIndex((theme) => theme.slug === slug);
    if (index >= 0) {
      return {
        theme: line.themes[index],
        line,
        previous: line.themes[index - 1],
        next: line.themes[index + 1],
      };
    }
  }
  return null;
}

/** The theme that one of AniList's tags stands for, if we have one. */
export const themeOfTag = (tag: string): Theme | undefined =>
  THEMES.find((theme) => theme.tag === tag);

/** What to ask AniList for to find a theme or another tag, from an address. */
export type ThemeFilter = {
  tag: string;
  /** How well it has to fit, in percent. */
  fit: number;
};

export function findFilter(slug: string, others: Theme[]): ThemeFilter | null {
  const own = findStop(slug)?.theme;
  if (own) return { tag: own.tag, fit: MIN_FIT };
  const other = others.find((theme) => theme.slug === slug);
  return other ? { tag: other.tag, fit: MIN_TAG_FIT } : null;
}

export const tagSlug = (tag: string) =>
  tag
    .toLowerCase()
    .replaceAll("'", "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** The page of a tag, which all of them have, also without being a theme. */
export const tagHref = (kind: MediaKind, tag: string) =>
  themeHref(kind, themeOfTag(tag)?.slug ?? tagSlug(tag));

type Tag = {
  name: string;
  description: string | null;
  isAdult: boolean;
  isGeneralSpoiler: boolean;
};

/** Tags that aren't one of our themes, as simple themes. */
export const toThemes = (tags: Tag[]): Theme[] =>
  tags
    .filter(
      ({ name, isAdult, isGeneralSpoiler }) =>
        !isAdult && !isGeneralSpoiler && !themeOfTag(name),
    )
    .map(({ name, description }) => ({
      slug: tagSlug(name),
      name,
      // Ours have no full stop either.
      about: description?.trim().replace(/\.$/, "") ?? "",
      tag: name,
    }));

type Tagged = {
  tags?: Pick<MediaDetail["tags"][number], "name" | "isMediaSpoiler">[];
};

/**
 * AniList also finds what only turns out to have a tag later on. Listing that
 * would give the story away.
 */
export const withoutSpoilers = <T extends Tagged>(media: T[], tag: string) =>
  media.filter(
    ({ tags }) => !tags?.some((it) => it.name === tag && it.isMediaSpoiler),
  );

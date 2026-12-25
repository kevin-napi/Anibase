import type { Title } from "./types";

export type SpotlightShow = {
  id: number;
  title: Title;
  characters: {
    nodes: { name: { full: string }; image: { large: string | null } }[];
  };
};

export type Spotlight = {
  animeId: number;
  animeTitle: Title;
  name: string;
  image: string;
};

/** Everyone who could be shown, in the order of the shows. */
export function toSpotlights(shows: SpotlightShow[]): Spotlight[] {
  return shows.flatMap(({ id, title, characters }) => {
    const character = characters.nodes[0];
    const image = character?.image.large;
    // AniList serves a "default" picture for characters without a portrait.
    if (!image || image.includes("/default.")) return [];
    return { animeId: id, animeTitle: title, name: character.name.full, image };
  });
}

/** Such as "2026-12", in UTC. Later months sort after earlier ones. */
export const monthOf = (date: Date): string => date.toISOString().slice(0, 7);

/** A season lasts three months, so the others in it are at most two back. */
export function twoMonthsBefore(month: string): string {
  const date = new Date(`${month}-01T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() - 2);
  return monthOf(date);
}

/**
 * Picks who to show in a new month: the most popular one whose anime wasn't
 * shown lately. If all were, it's the one from the longest ago.
 */
export function pickSpotlight(
  spotlights: Spotlight[],
  /** The anime of the months before, latest first. */
  recent: number[],
): Spotlight | null {
  const lastShown = ({ animeId }: Spotlight) => {
    const index = recent.indexOf(animeId);
    return index < 0 ? Infinity : index;
  };
  const longestAgo = Math.max(...spotlights.map(lastShown));
  return spotlights.find((it) => lastShown(it) === longestAgo) ?? null;
}

/**
 * A pick for when nothing can be kept. The first month of a season gets the most
 * popular anime, the second month the runner-up, and so on.
 */
export function guessSpotlight(
  spotlights: Spotlight[],
  month: string,
): Spotlight | null {
  const monthOfSeason = (Number(month.slice(5)) - 1) % 3;
  return spotlights[monthOfSeason % spotlights.length] ?? null;
}

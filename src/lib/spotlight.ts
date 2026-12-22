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

/**
 * Picks the character shown in the home page logo this month. A season lasts
 * three months, so its first month features the most popular show, the second
 * month the runner-up, and so on. Shows without a portrait are skipped.
 */
export function pickSpotlight(
  shows: SpotlightShow[],
  date: Date,
): Spotlight | null {
  const candidates = shows.flatMap(({ id, title, characters }) => {
    const character = characters.nodes[0];
    const image = character?.image.large;
    // AniList serves a "default" picture for characters without a portrait.
    if (!image || image.includes("/default.")) return [];
    return { animeId: id, animeTitle: title, name: character.name.full, image };
  });
  const monthOfSeason = date.getUTCMonth() % 3;
  return candidates[monthOfSeason % candidates.length] ?? null;
}

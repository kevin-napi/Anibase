import { displayTitle } from "./format.ts";
import type { AnimeSummary, Cover, Person, Title } from "./types";

export type StudioNode = {
  id: number;
  name: string;
  media: { nodes: { isAdult: boolean; title: Title; coverImage: Cover }[] };
};

/**
 * Companies have no pictures, so they show their best-known anime. Leaves out
 * ones without any, or best known for adult work.
 */
export const toCompanies = (
  studios: StudioNode[],
): (Person & { note: string })[] =>
  studios.flatMap(({ id, name, media }) => {
    const [first] = media.nodes;
    if (!first || first.isAdult) return [];
    const titles = media.nodes
      .filter(({ isAdult }) => !isAdult)
      .map(({ title }) => displayTitle(title));
    return {
      id,
      name,
      image: first.coverImage.extraLarge,
      note: [...new Set(titles)].slice(0, 2).join(", "),
    };
  });

/**
 * A company's anime once each: AniList repeats those it had two roles in, such
 * as studio and producer. Null when it's best known for adult work.
 */
export function companyAnime<T extends AnimeSummary>(
  best: { isAdult: boolean } | undefined,
  nodes: (T & { isAdult: boolean })[],
): T[] | null {
  if (best?.isAdult) return null;
  return nodes.filter(
    ({ id, isAdult }, index) =>
      !isAdult && nodes.findIndex((node) => node.id === id) === index,
  );
}

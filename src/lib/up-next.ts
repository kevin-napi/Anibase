import { displayTitle } from "./format.ts";
import { isUnreleased, progressLabel, type ListEntry } from "./list.ts";
import type { AnimeSummary } from "./types.ts";

/** Phones only show the first few of these. */
export const UP_NEXT = 6;

/** Shows skip a week now and then, and longer over the holidays. */
const STILL_NEW = 15 * 86_400;

export type UpNextItem = {
  id: number;
  title: string;
  cover: AnimeSummary["coverImage"];
  /** The one to watch now. */
  episode: number;
  /** How much of the show is watched, from 0 to 1, or null if nobody knows. */
  watched: number | null;
  isNew: boolean;
  /** "3 episodes to watch" */
  label: string;
};

type Schedule = Pick<AnimeSummary, "status" | "episodes" | "nextAiringEpisode">;

/** How many episodes are out, or null if AniList doesn't say. */
export function episodesOut(
  { status, episodes, nextAiringEpisode: next }: Schedule,
  /** In milliseconds. */
  now: number,
): number | null {
  if (isUnreleased({ status })) return 0;
  // AniList's answer is kept for hours, so "next" can have aired since.
  if (next)
    return next.airingAt * 1000 <= now ? next.episode : next.episode - 1;
  return status === "FINISHED" ? episodes : null;
}

/** The next episode of each show that has one out, new episodes first. */
export function upNext(
  /** Those someone is watching, in the order to show them. */
  rows: (Pick<ListEntry, "progress"> & { mediaId: number })[],
  anime: Map<number, AnimeSummary>,
  now: number,
): UpNextItem[] {
  const items = rows.flatMap(({ mediaId, progress }): UpNextItem[] => {
    const media = anime.get(mediaId);
    if (!media) return [];
    const { episodes, nextAiringEpisode: next } = media;
    const out = episodesOut(media, now);
    if (progress >= (out ?? episodes ?? Infinity)) return [];
    const left = out === null ? null : out - progress;
    return [
      {
        id: mediaId,
        title: displayTitle(media.title),
        cover: media.coverImage,
        episode: progress + 1,
        watched: episodes ? progress / episodes : null,
        isNew:
          left === 1 &&
          next !== null &&
          next.airingAt - now / 1000 <= STILL_NEW,
        label:
          left === null
            ? progressLabel("anime", progress, episodes)
            : `${left.toLocaleString("en-US")} ${left === 1 ? "episode" : "episodes"} to watch`,
      },
    ];
  });
  return [
    ...items.filter(({ isNew }) => isNew),
    ...items.filter(({ isNew }) => !isNew),
  ].slice(0, UP_NEXT);
}

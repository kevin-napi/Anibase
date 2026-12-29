import "server-only";
import { getRecapMedia } from "./anilist";
import { lastDay } from "./finish-day";
import { getFinished, getFinishYears } from "./list-data";
import { orNull } from "./list-load";
import { getYearStreak } from "./loot-data";
import { makeRecap, pickYear } from "./recap";

export const thisYear = () => Number(lastDay().slice(0, 4));

/** Someone's year in anime. The recap is null when AniList isn't responding. */
export async function loadRecap(userId: string, asked: unknown) {
  const { years, undated } = await getFinishYears(userId);
  const { year, choices } = pickYear(asked, years, thisYear());
  const [rows, streak] = await Promise.all([
    getFinished(userId, year),
    getYearStreak(userId, year),
  ]);
  const media = await orNull(getRecapMedia(rows.map((row) => row.mediaId)));
  return {
    year,
    choices,
    undated,
    streak,
    recap: media && makeRecap(rows, media),
  };
}

"use server";

import type { ReactNode } from "react";
import { getSeason } from "@/lib/anilist";
import { currentSeason, homeSeasons, seasonName } from "@/lib/format";
import { SeasonTickets } from "./season-tickets";

/**
 * The tickets of one of the seasons on the home page, by its name, or null if
 * they can't be loaded. Others are refused, as anyone could ask for many.
 */
export async function loadSeason(name: string): Promise<ReactNode> {
  const season = homeSeasons(currentSeason(new Date())).find(
    (it) => seasonName(it) === name,
  );
  if (!season) return null;
  try {
    return <SeasonTickets anime={await getSeason(season)} season={season} />;
  } catch (error) {
    console.error(error);
    return null;
  }
}

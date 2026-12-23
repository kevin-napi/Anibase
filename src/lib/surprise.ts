import "server-only";
import { redirect, unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import { getWellRated } from "./anilist";
import { browseHref, hourlyDraw, pickOne } from "./browse";
import type { MediaKind } from "./types";

/** Sends whoever asks to a random, well-rated title. */
export async function openSurprise(kind: MediaKind): Promise<never> {
  await connection();
  let id: number | undefined;
  try {
    const draw = hourlyDraw(await getWellRated(kind), new Date());
    id = pickOne(draw, Math.random());
  } catch (error) {
    unstable_rethrow(error);
    console.error(error);
  }
  redirect(id ? `/${kind}/${id}` : `${browseHref(kind)}?surprise=none`);
}

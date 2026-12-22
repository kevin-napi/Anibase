"use server";

import { getCurrentUser } from "./auth";
import { boxDay, type LootCard } from "./loot";
import { openBox } from "./loot-data";

export async function openDailyBox(): Promise<
  { cards: LootCard[] } | { error: string }
> {
  const user = await getCurrentUser();
  if (!user) {
    return { error: "You've been signed out. Sign in and try again." };
  }
  try {
    return { cards: await openBox(user.id, boxDay(new Date())) };
  } catch (error) {
    console.error("Could not open a box", error);
    return {
      error:
        "Your box wouldn't open. You haven't lost it; try again in a minute.",
    };
  }
}

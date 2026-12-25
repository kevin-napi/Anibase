"use server";

import { getCurrentUser } from "./auth";
import { MAX_BOXES } from "./gifts";
import { boxDay, parseTrade, type LootCard, type TradeCard } from "./loot";
import {
  getTradeChoices,
  openBox,
  openGiftBox,
  openTestBox,
  tradeCards,
} from "./loot-data";

const SIGNED_OUT = "You've been signed out. Sign in and try again.";

export async function openDailyBox(): Promise<
  { cards: LootCard[] } | { error: string }
> {
  const user = await getCurrentUser();
  if (!user) {
    return { error: SIGNED_OUT };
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

/** Opens a box of a gift, by the gift's id and which of its boxes it is. */
export async function openGift(
  giftId: unknown,
  box: unknown,
): Promise<{ cards: LootCard[] } | { error: string }> {
  const user = await getCurrentUser();
  if (!user) return { error: SIGNED_OUT };
  const isId = (value: unknown): value is number =>
    Number.isInteger(value) && Number(value) > 0 && Number(value) < 2 ** 31;
  const gone = {
    error: "That box is already open. Reload to see what's left.",
  };
  if (!isId(giftId) || !isId(box) || box > MAX_BOXES) return gone;
  try {
    const cards = await openGiftBox(user.id, boxDay(new Date()), giftId, box);
    return cards ? { cards } : gone;
  } catch (error) {
    console.error("Could not open a gift box", error);
    return {
      error:
        "Your gift box wouldn't open. You haven't lost it; try again in a minute.",
    };
  }
}

/** Refuses outside development. */
export async function openFreeTestBox(): Promise<
  { cards: LootCard[] } | { error: string }
> {
  const user = await getCurrentUser();
  if (!user) return { error: SIGNED_OUT };
  try {
    return { cards: await openTestBox(user.id, boxDay(new Date())) };
  } catch (error) {
    console.error("Could not open a test box", error);
    return {
      error:
        "That box wouldn't open. After a few in a row AniList needs a minute.",
    };
  }
}

export async function loadTradeChoices(): Promise<
  { choices: TradeCard[] } | { error: string }
> {
  const user = await getCurrentUser();
  if (!user) return { error: SIGNED_OUT };
  try {
    return { choices: await getTradeChoices(user.id) };
  } catch (error) {
    console.error("Could not load cards to trade", error);
    return { error: "Your cards aren't loading. Try again in a minute." };
  }
}

/** Takes the keys of ten cards. */
export async function tradeForBox(
  keys: unknown,
): Promise<{ cards: LootCard[] } | { error: string }> {
  const user = await getCurrentUser();
  if (!user) return { error: SIGNED_OUT };
  const chosen = parseTrade(keys);
  if (!chosen) return { error: "Pick 10 different cards to trade." };
  try {
    const trade = await tradeCards(user.id, boxDay(new Date()), chosen);
    if ("cards" in trade) return trade;
    return {
      error:
        trade.refused === "box unopened"
          ? "A new day has started. Reload and open today's box first."
          : "Some of those cards are already gone. Reload and pick again.",
    };
  } catch (error) {
    console.error("Could not trade cards", error);
    return {
      error: "The trade didn't go through. Reload to check your cards.",
    };
  }
}

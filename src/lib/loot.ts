import type { Title } from "./types";

/** Most common first. Named after where you'd sit, to go with the tickets. */
export const RARITIES = [
  "standing_room",
  "balcony",
  "front_row",
  "backstage",
  "headliner",
] as const;
export type Rarity = (typeof RARITIES)[number];

type RarityInfo = {
  label: string;
  who: string;
  /** Out of 1000, for each character in a box. */
  chance: number;
  color: string;
};

export const RARITY_INFO: Record<Rarity, RarityInfo> = {
  standing_room: {
    label: "Standing Room",
    who: "Under 10 favorites",
    chance: 550,
    color: "#9db0b5",
  },
  balcony: {
    label: "Balcony",
    who: "10 or more favorites",
    chance: 280,
    color: "#5fc3b0",
  },
  front_row: {
    label: "Front Row",
    who: "Top 5,000",
    chance: 130,
    color: "#6db3f2",
  },
  backstage: {
    label: "Backstage",
    who: "Top 1,000",
    chance: 35,
    color: "#d58cf0",
  },
  headliner: {
    label: "Headliner",
    who: "Top 100",
    chance: 5,
    color: "#ffc845",
  },
};

export const BOX_SIZE = 10;
/** How many cards buy a trade-in box, which has to hold fewer than it costs. */
export const TRADE_SIZE = 10;
export const TRADE_BOX_SIZE = 5;
/** Every seventh box of a streak holds twice as many cards. */
export const STREAK_GOAL = 7;

/** The popularity ranking is read in pages of 50; both ends are included. */
export const RANK_PAGE_SIZE = 50;
export const LAST_RANK = 5000;
/** The rarities that follow the ranking, so everyone in them can be listed. */
export const RANKED_RARITIES = ["headliner", "backstage", "front_row"] as const;
export type RankedRarity = (typeof RANKED_RARITIES)[number];
export const RANK_PAGES: Record<RankedRarity, [first: number, last: number]> = {
  headliner: [1, 2],
  backstage: [3, 20],
  front_row: [21, LAST_RANK / RANK_PAGE_SIZE],
};

const BALCONY_FAVOURITES = 10;

/** A character as shown on a card. */
export type LootCard = {
  id: number;
  name: string;
  image: string;
  series: Title;
  rarity: Rarity;
};

export type Candidate = Omit<LootCard, "rarity"> & { favourites: number };

export type CandidateSource = {
  /** One page of the popularity ranking. */
  ranked: (page: number) => Promise<Candidate[]>;
  /** A random handful from the whole database. */
  sample: () => Promise<Candidate[]>;
  /** Favourites of the last ranked character. */
  lastRankedFavourites: number;
};

/** Returns a whole number from 0 up to, but not including, max. */
export type RandomInt = (max: number) => number;

const isRanked = (rarity: Rarity): rarity is RankedRarity =>
  (RANKED_RARITIES as readonly Rarity[]).includes(rarity);

/** Reads /lineup's URL: which rarity, and which of its pages. */
export function parseLineup(params: {
  rarity?: string | string[];
  page?: string | string[];
}): { rarity: RankedRarity; page: number; pages: number; rankPage: number } {
  const rarity =
    RANKED_RARITIES.find((ranked) => ranked === params.rarity) ?? "headliner";
  const [first, last] = RANK_PAGES[rarity];
  const pages = last - first + 1;
  const requested = Math.trunc(Number(params.page)) || 1;
  const page = Math.min(Math.max(requested, 1), pages);
  return { rarity, page, pages, rankPage: first + page - 1 };
}

export function rollRarity(random: RandomInt): Rarity {
  let roll = random(1000);
  for (const rarity of RARITIES) {
    roll -= RARITY_INFO[rarity].chance;
    if (roll < 0) return rarity;
  }
  throw new Error("Rarity chances must add up to 1000");
}

/** Picks a box of different characters, each with its own rarity roll. */
export async function fillBox(
  random: RandomInt,
  source: CandidateSource,
  size = BOX_SIZE,
): Promise<LootCard[]> {
  const cards: LootCard[] = [];
  const pool: Candidate[] = [];
  let samples = 0;
  const maxSamples = Math.ceil(size * 0.8); // Bigger boxes need more to pick from.

  function take(candidates: Candidate[], rarity: Rarity): boolean {
    const fresh = candidates.filter((c) => !cards.some((x) => x.id === c.id));
    if (fresh.length === 0) return false;
    const { id, name, image, series } = fresh[random(fresh.length)];
    cards.push({ id, name, image, series, rarity });
    return true;
  }

  for (let slot = 0; slot < size; slot++) {
    const rarity = rollRarity(random);
    if (isRanked(rarity)) {
      const pages = RANK_PAGES[rarity];
      const page = pages[0] + random(pages[1] - pages[0] + 1);
      if (!take(await source.ranked(page), rarity)) {
        throw new Error(`No characters on popularity page ${page}`);
      }
      continue;
    }

    // Anyone at or above the last rank belongs to the ranked rarities.
    const fits = ({ favourites }: Candidate) =>
      rarity === "balcony"
        ? favourites >= BALCONY_FAVOURITES &&
          favourites < source.lastRankedFavourites
        : favourites < BALCONY_FAVOURITES;
    while (!take(pool.filter(fits), rarity)) {
      if (samples++ === maxSamples) throw new Error(`No ${rarity} found`);
      pool.push(...(await source.sample()));
    }
  }
  return cards;
}

/** Boxes renew at midnight UTC. Returns the day as YYYY-MM-DD. */
export function boxDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** When the next box is ready, in Unix seconds. */
export function nextBoxAt(date: Date): number {
  return (
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 1) /
    1000
  );
}

export type Streak = {
  /** Boxes opened in a row, counting today's once it's open. */
  length: number;
  /** Boxes opened towards the next double box: 1 to 7, or 0 before the first. */
  progress: number;
  /** Whether today's box, opened or not, is a double one. */
  isDoubleToday: boolean;
};

const dayNumber = (day: string) => Date.parse(day) / 86_400_000;

/** The longest streak there ever was, by the same rule as streakOf. */
export function longestStreak(days: string[]): number {
  let longest = 0;
  let length = 0;
  let previous = Infinity;
  for (const day of days.map(dayNumber)) {
    length = previous - day > 2 ? 1 : length + 1;
    longest = Math.max(longest, length);
    previous = day;
  }
  return longest;
}

/**
 * Missing one day keeps a streak going; missing two in a row ends it.
 * Takes the days boxes were opened, newest first.
 */
export function streakOf(days: string[], today: string): Streak {
  let length = 0;
  let previous = dayNumber(today);
  for (const day of days.map(dayNumber)) {
    if (previous - day > 2) break;
    length++;
    previous = day;
  }
  const withToday = days[0] === today ? length : length + 1;
  return {
    length,
    progress: length === 0 ? 0 : ((length - 1) % STREAK_GOAL) + 1,
    isDoubleToday: withToday % STREAK_GOAL === 0,
  };
}

/** Names one copy of a card: the box it came from and its place in there. */
export type CopyKey = `${string}:${number}`;

/** A card someone can trade in. */
export type TradeCard = LootCard & { key: CopyKey; isSpare: boolean };

/** Checks which cards the browser asks to trade: exactly ten different ones. */
export function parseTrade(
  value: unknown,
): { day: string; slot: number }[] | null {
  if (!Array.isArray(value) || new Set(value).size !== TRADE_SIZE) return null;
  const copies = value.flatMap((key) => {
    const match = /^(\d{4}-\d{2}-\d{2}):(\d{1,4})$/.exec(String(key));
    return match && !Number.isNaN(Date.parse(match[1]))
      ? [{ day: match[1], slot: Number(match[2]) }]
      : [];
  });
  return copies.length === value.length && value.length === TRADE_SIZE
    ? copies
    : null;
}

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

export const BOX_SIZE = 5;

/** The popularity ranking is read in pages of 50; both ends are included. */
export const RANK_PAGE_SIZE = 50;
export const LAST_RANK = 5000;
const RANK_PAGES: Partial<Record<Rarity, [first: number, last: number]>> = {
  headliner: [1, 2],
  backstage: [3, 20],
  front_row: [21, LAST_RANK / RANK_PAGE_SIZE],
};

const BALCONY_FAVOURITES = 10;
const MAX_SAMPLES = 4;

/** A character as shown on a card. */
export type LootCard = {
  id: number;
  name: string;
  image: string;
  /** Null when the series is a manga, which has no page here. */
  animeId: number | null;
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
): Promise<LootCard[]> {
  const cards: LootCard[] = [];
  const pool: Candidate[] = [];
  let samples = 0;

  function take(candidates: Candidate[], rarity: Rarity): boolean {
    const fresh = candidates.filter((c) => !cards.some((x) => x.id === c.id));
    if (fresh.length === 0) return false;
    const { id, name, image, animeId, series } = fresh[random(fresh.length)];
    cards.push({ id, name, image, animeId, series, rarity });
    return true;
  }

  for (let slot = 0; slot < BOX_SIZE; slot++) {
    const rarity = rollRarity(random);
    const pages = RANK_PAGES[rarity];
    if (pages) {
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
      if (samples++ === MAX_SAMPLES) throw new Error(`No ${rarity} found`);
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

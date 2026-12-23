/** What someone has done on the site, as far as the viewer may know. */
export type BadgeFacts = {
  joinedAt: Date;
  /** How many of the kinds of favorites have at least one. */
  favoriteKinds: number;
  /** Without those a moderator removed. */
  reviews: number;
  posts: number;
  friends: number;
  /** Null when it's hidden from the viewer, as is the collection. */
  list: ListFacts | null;
  collection: CollectionFacts | null;
};

export type ListFacts = {
  /** Episodes watched and chapters read. */
  episodes: number;
  chapters: number;
  animeCompleted: number;
  mangaCompleted: number;
  rated: number;
};

/** Counts everything someone ever got, also what they traded away since. */
export type CollectionFacts = {
  /** The most boxes they ever opened in a row. */
  longestStreak: number;
  /** Different characters. */
  characters: number;
  headliners: number;
};

/** The first accounts are from December 22, 2026. */
const FIRST_YEAR_ENDS = new Date("2027-12-22T00:00:00Z");

type BadgeInfo = {
  id: string;
  name: string;
  /** What to do for it, and what someone who has it did. */
  how: string;
  done: string;
  /** How much of what's counted it takes. */
  goal: number;
  shape: "round" | "square" | "hexagon";
  /** One of the inks in globals.css. */
  ink: string;
  /** A line drawing of 24 by 24. */
  icon: string;
};

/**
 * What a badge counts. Those that count something people can hide have to say
 * so with `from`, and then don't get to see anything else.
 */
export type Badge = BadgeInfo &
  (
    | {
        from?: undefined;
        count: (facts: Omit<BadgeFacts, "list" | "collection">) => number;
      }
    | { from: "list"; count: (list: ListFacts) => number }
    | { from: "collection"; count: (collection: CollectionFacts) => number }
  );

/** Easiest first. Profiles show the hardest ones that someone has. */
export const BADGES: Badge[] = [
  {
    id: "packed",
    name: "All packed",
    how: "Pick a favorite anime, manga, character and voice actor",
    done: "Picked favorites of every kind",
    goal: 4,
    count: (facts) => facts.favoriteKinds,
    shape: "round",
    ink: "teal",
    icon: "M4 8h16v11H4zM9 8V5h6v3M4 13h16M8 13v2M16 13v2",
  },
  {
    id: "postcard",
    name: "Postcard",
    how: "Write your first forum post",
    done: "Wrote in the forum",
    goal: 1,
    count: (facts) => facts.posts,
    shape: "square",
    ink: "blue",
    icon: "M3 5h18v14H3zM13 8v8M16 8h2v3h-2zM5.5 10h5M5.5 13h5",
  },
  {
    id: "first-stop",
    name: "First stop",
    how: "Finish your first anime or manga",
    done: "Finished a first anime or manga",
    goal: 1,
    from: "list",
    count: (list) => list.animeCompleted + list.mangaCompleted,
    shape: "round",
    ink: "green",
    icon: "M12 21s6.5-6 6.5-11a6.5 6.5 0 0 0-13 0c0 5 6.5 11 6.5 11zM12 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z",
  },
  {
    id: "commuter",
    name: "Commuter",
    how: "Open 7 daily boxes in a row",
    done: "7 daily boxes in a row",
    goal: 7,
    from: "collection",
    count: (collection) => collection.longestStreak,
    shape: "round",
    ink: "orange",
    icon: "M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 7v5l3.5 2",
  },
  {
    id: "early-passenger",
    name: "Early passenger",
    how: "Join in the site's first year",
    done: "Joined in the first year",
    goal: 1,
    count: (facts) => Number(facts.joinedAt < FIRST_YEAR_ENDS),
    shape: "square",
    ink: "teal",
    icon: "M3 18h18M6 18a6 6 0 0 1 12 0M12 5v4M4.5 9l2.5 2.5M19.5 9L17 11.5",
  },
  {
    id: "good-company",
    name: "Good company",
    how: "Have 5 friends",
    done: "Has 5 friends",
    goal: 5,
    count: (facts) => facts.friends,
    shape: "round",
    ink: "pink",
    icon: "M8.5 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM16.5 7a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM3 19c0-3.5 2-5.5 5.5-5.5S14 15.5 14 19M16 14.5c3 0 5 1.5 5 4.5",
  },
  {
    id: "ticket-inspector",
    name: "Ticket inspector",
    how: "Rate 50 anime or manga",
    done: "Rated 50 anime and manga",
    goal: 50,
    from: "list",
    count: (list) => list.rated,
    shape: "square",
    ink: "purple",
    icon: "M3 7h18v3.5a1.5 1.5 0 0 0 0 3V17H3v-3.5a1.5 1.5 0 0 0 0-3zM8.5 12l2.5 2.5 4.5-5",
  },
  {
    id: "critic",
    name: "Critic",
    how: "Write 10 reviews",
    done: "Wrote 10 reviews",
    goal: 10,
    count: (facts) => facts.reviews,
    shape: "hexagon",
    ink: "red",
    icon: "M4 20l1-4.5L16.5 4l3.5 3.5L8.5 19zM14 6.5l3.5 3.5M13 20h7",
  },
  {
    id: "souvenir-hunter",
    name: "Souvenir hunter",
    how: "Collect 100 different characters",
    done: "Collected 100 characters",
    goal: 100,
    from: "collection",
    count: (collection) => collection.characters,
    shape: "round",
    ink: "blue",
    icon: "M5 8h14l1 12H4zM9 8V7a3 3 0 0 1 6 0v1M12 11.5l1 2 2.2.3-1.6 1.5.4 2.2-2-1-2 1 .4-2.2-1.6-1.5 2.2-.3z",
  },
  {
    id: "regular",
    name: "Regular",
    how: "Open 30 daily boxes in a row",
    done: "30 daily boxes in a row",
    goal: 30,
    from: "collection",
    count: (collection) => collection.longestStreak,
    shape: "hexagon",
    ink: "orange",
    icon: "M4 6h16v14H4zM4 10h16M8 4v4M16 4v4M9 15l2 2 4-4",
  },
  {
    id: "bookworm",
    name: "Bookworm",
    how: "Read 500 chapters",
    done: "Read 500 chapters",
    goal: 500,
    from: "list",
    count: (list) => list.chapters,
    shape: "square",
    ink: "green",
    icon: "M12 7c-2-1.5-5-2-8.5-2v13c3.5 0 6.5.5 8.5 2 2-1.5 5-2 8.5-2V5C17 5 14 5.5 12 7zM12 7v13",
  },
  {
    id: "season-ticket",
    name: "Season ticket",
    how: "Finish 100 anime",
    done: "Finished 100 anime",
    goal: 100,
    from: "list",
    count: (list) => list.animeCompleted,
    shape: "square",
    ink: "blue",
    icon: "M3 7h18v3.5a1.5 1.5 0 0 0 0 3V17H3v-3.5a1.5 1.5 0 0 0 0-3zM15 7v2M15 11v2M15 15v2M7 12h4",
  },
  {
    id: "night-train",
    name: "Night train",
    how: "Watch 1,000 episodes",
    done: "Watched 1,000 episodes",
    goal: 1000,
    from: "list",
    count: (list) => list.episodes,
    shape: "round",
    ink: "purple",
    icon: "M7 4h10a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM5 11h14M9 14h.01M15 14h.01M8 17l-2 3.5M16 17l2 3.5",
  },
  {
    id: "first-class",
    name: "First class",
    how: "Find a headliner in a box",
    done: "Found a headliner",
    goal: 1,
    from: "collection",
    count: (collection) => collection.headliners,
    shape: "hexagon",
    ink: "gold",
    icon: "M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z",
  },
];

export type BadgeState = { badge: Badge } & (
  | { status: "earned" }
  /** Not earned yet: how much of the goal is done. */
  | { status: "open"; progress: number }
  /** Based on what's hidden from the viewer, whether it's earned or not. */
  | { status: "private" }
);

/** Every badge, in the order of BADGES. */
export function badgeStates(facts: BadgeFacts): BadgeState[] {
  return BADGES.map((badge) => {
    const progress = countFor(badge, facts);
    if (progress === null) return { badge, status: "private" };
    if (progress >= badge.goal) return { badge, status: "earned" };
    return { badge, status: "open", progress };
  });
}

function countFor(badge: Badge, facts: BadgeFacts): number | null {
  switch (badge.from) {
    case "list":
      return facts.list && badge.count(facts.list);
    case "collection":
      return facts.collection && badge.count(facts.collection);
    default:
      return badge.count(facts);
  }
}

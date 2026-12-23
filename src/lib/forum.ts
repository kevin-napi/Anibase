import { cleanText } from "./text.ts";

export type Board = {
  id: string;
  name: string;
  about: string;
  /** Only moderators start topics here; anyone can reply. */
  isStaffOnly?: boolean;
  /** The site starts the topics here: see lib/episode-topics.ts. */
  isAutomatic?: boolean;
};

/** Ids are in addresses and in the database, so names can change but not ids. */
export const BOARD_GROUPS: { name: string; boards: Board[] }[] = [
  {
    name: "Anime and manga",
    boards: [
      {
        id: "anime",
        name: "Anime",
        about: "Series, films and seasons, old and new.",
      },
      {
        id: "episodes",
        name: "Episodes",
        about: "New episodes of popular anime, as they air in Japan.",
        isAutomatic: true,
      },
      {
        id: "manga",
        name: "Manga",
        about: "Chapters, light novels and what to read after the anime ends.",
      },
      {
        id: "recommendations",
        name: "Recommendations",
        about: "Say what you like and find your next favorite.",
      },
    ],
  },
  {
    name: "Everything else",
    boards: [
      {
        id: "creations",
        name: "Creations",
        about: "Share your drawings, edits, cosplay and writing.",
      },
      {
        id: "games-and-music",
        name: "Games and music",
        about: "What you're playing and listening to.",
      },
      {
        id: "off-topic",
        name: "Off-topic",
        about: "Whatever fits nowhere else.",
      },
    ],
  },
  {
    name: "Anibase",
    boards: [
      {
        id: "announcements",
        name: "Announcements",
        about: "News about the site.",
        isStaffOnly: true,
      },
      {
        id: "introductions",
        name: "Introductions",
        about: "New here? Say hi.",
      },
      {
        id: "feedback",
        name: "Site feedback",
        about: "Ideas, problems and lootbox complaints.",
      },
    ],
  },
];

export const BOARDS = BOARD_GROUPS.flatMap((group) => group.boards);

export function findBoard(id: unknown): Board | undefined {
  return BOARDS.find((board) => board.id === id);
}

export const TOPICS_PER_PAGE = 20;
export const POSTS_PER_PAGE = 20;

export const MIN_TITLE = 3;
export const MAX_TITLE = 120;
export const MAX_POST = 10_000;
export const MAX_POST_IMAGES = 4;
/** How many quoted posts in one reply count for notifications. */
export const MAX_QUOTES = 5;

export const MIN_OPTIONS = 2;
export const MAX_OPTIONS = 10;
export const MAX_QUESTION = 200;
export const MAX_OPTION = 100;

/** Who a post is by when its writer has no public profile. */
export const NO_PROFILE = "Someone without a profile";

export type PostInput = { body: string; images: string[] };
export type PollInput = { question: string; options: string[] };

const length = (text: string) => [...text].length;
const oneLine = (value: unknown) => cleanText(value).replace(/\s+/g, " ");

function fields(input: unknown): Record<string, unknown> {
  return typeof input === "object" && input !== null
    ? (input as Record<string, unknown>)
    : {};
}

export function isImageId(value: unknown): value is string {
  return typeof value === "string" && /^[\w-]{22}$/.test(value);
}

/** Checks a submitted post: some text, some images, or both. */
export function parsePost(input: unknown): PostInput | { error: string } {
  const { body, images } = fields(input);
  const text = cleanText(body);
  const ids = [...new Set(Array.isArray(images) ? images : [])];
  if (!ids.every(isImageId)) {
    return { error: "One of the images didn't upload. Add it again." };
  }
  if (ids.length > MAX_POST_IMAGES) {
    return { error: `Add up to ${MAX_POST_IMAGES} images to a post.` };
  }
  if (!text && ids.length === 0) return { error: "Write something first." };
  if (length(text) > MAX_POST) {
    return {
      error: `Keep posts to ${MAX_POST} characters. This one has ${length(text)}.`,
    };
  }
  return { body: text, images: ids };
}

export function parseTitle(value: unknown): string | { error: string } {
  const title = oneLine(value);
  if (length(title) < MIN_TITLE || length(title) > MAX_TITLE) {
    return {
      error: `Titles need ${MIN_TITLE} to ${MAX_TITLE} characters.`,
    };
  }
  return title;
}

/** Checks a submitted poll. Options left empty don't count. */
export function parsePoll(input: unknown): PollInput | { error: string } {
  const poll = fields(input);
  const question = oneLine(poll.question);
  const options = (Array.isArray(poll.options) ? poll.options : [])
    .map(oneLine)
    .filter(Boolean);
  if (!question) return { error: "Your poll needs a question." };
  if (length(question) > MAX_QUESTION) {
    return { error: `Keep the question to ${MAX_QUESTION} characters.` };
  }
  if (options.length < MIN_OPTIONS || options.length > MAX_OPTIONS) {
    return {
      error: `Polls need ${MIN_OPTIONS} to ${MAX_OPTIONS} options.`,
    };
  }
  if (options.some((option) => length(option) > MAX_OPTION)) {
    return { error: `Keep each option to ${MAX_OPTION} characters.` };
  }
  if (new Set(options.map((o) => o.toLowerCase())).size < options.length) {
    return { error: "Two of the options are the same." };
  }
  return { question, options };
}

/** A database id from an address or the browser. */
export function isRowId(value: unknown): value is number {
  return (
    Number.isInteger(value) && Number(value) > 0 && Number(value) < 2 ** 31
  );
}

export function areRowIds(value: unknown, max: number): value is number[] {
  return Array.isArray(value) && value.length <= max && value.every(isRowId);
}

export const lastPageOf = (total: number, pageSize: number) =>
  Math.max(1, Math.ceil(total / pageSize));

/** The page asked for in an address, kept within what exists. */
export function pageFrom(value: unknown, lastPage: number): number {
  return Math.min(Math.max(Math.trunc(Number(value)) || 1, 1), lastPage);
}

/** Where a post is, given how many come before it in its topic. */
export function postHref(topicId: number, postId: number, before: number) {
  const page = Math.floor(before / POSTS_PER_PAGE) + 1;
  return `/forum/topic/${topicId}${page > 1 ? `?page=${page}` : ""}#post-${postId}`;
}

const STEPS: [minutes: number, unit: string][] = [
  [60 * 24, "day"],
  [60, "hour"],
  [1, "minute"],
];

/** "5 minutes ago", or the date once it's over a week ago. */
export function timeAgo(date: Date, now: Date): string {
  const minutes = Math.floor((now.getTime() - date.getTime()) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes >= 60 * 24 * 7) {
    return date.toLocaleDateString("en-US", {
      dateStyle: "medium",
      timeZone: "UTC",
    });
  }
  const [size, unit] = STEPS.find(([step]) => minutes >= step)!;
  const amount = Math.floor(minutes / size);
  return `${amount} ${unit}${amount === 1 ? "" : "s"} ago`;
}

export const MAX_SEARCH = 100;
const MAX_WORDS = 6;

/** The words to look for, without repeats. */
export function searchWords(value: unknown): string[] {
  const text = [...oneLine(typeof value === "string" ? value : "")]
    .slice(0, MAX_SEARCH)
    .join("");
  const words = text.toLowerCase().split(" ").filter(Boolean);
  return [...new Set(words)].slice(0, MAX_WORDS);
}

const EXCERPT = 200;

/** The part of a text around the first of the words. */
export function excerpt(text: string, words: string[]): string {
  const lower = text.toLowerCase();
  const places = words
    .map((word) => lower.indexOf(word))
    .filter((at) => at >= 0);
  const first = places.length > 0 ? Math.min(...places) : 0;
  let start = Math.max(0, first - 60);
  // Not in the middle of a word, unless the text has no spaces.
  if (start > 0) {
    const space = text.indexOf(" ", start);
    if (space >= 0 && space < first) start = space + 1;
  }
  const cut = [...text.slice(start)].slice(0, EXCERPT).join("").trimEnd();
  const isWhole = start + cut.length >= text.trimEnd().length;
  return `${start > 0 ? "…" : ""}${cut}${isWhole ? "" : "…"}`;
}

/** A text in pieces, every other one being one of the words. */
export function splitAtWords(text: string, words: string[]): string[] {
  if (words.length === 0) return [text];
  const longestFirst = [...words].sort((a, b) => b.length - a.length);
  const pattern = longestFirst
    .map((word) => word.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&"))
    .join("|");
  return text.split(new RegExp(`(${pattern})`, "giu"));
}

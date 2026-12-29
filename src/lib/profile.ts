import { isMediaId } from "./list.ts";
import { cleanText } from "./text.ts";

/** What people can have favorites of, in the order they're chosen. */
export const FAVORITE_KINDS = [
  "anime",
  "manga",
  "characters",
  "voices",
] as const;
export type FavoriteKind = (typeof FAVORITE_KINDS)[number];

export const FAVORITE_NAMES: Record<FavoriteKind, string> = {
  anime: "anime",
  manga: "manga",
  characters: "characters",
  voices: "voice actors",
};

/** AniList ids of each kind, best first. */
export type Favorites = Record<FavoriteKind, number[]>;

/** Of each kind. */
export const MAX_FAVORITES = 5;
export const MAX_BIO = 300;
export const MAX_NAME = 30;

export type Profile = {
  handle: string;
  name: string;
  bio: string;
  picture: Picture;
  favorites: Favorites;
  showList: boolean;
  showCollection: boolean;
};

/** From Discord or Google, a collected character, uploaded, or an initial. */
export type Picture =
  | { from: "login" }
  | { from: "upload"; id: string }
  /** Without `galleryId` it's the picture from AniList. */
  | { from: "character"; id: number; galleryId?: string }
  | { from: "initial" };

const HANDLE = /^[a-z0-9_]{3,20}$/;
// Names that would look like they speak for the site.
const RESERVED = new Set([
  "admin",
  "administrator",
  "anibase", // The site's first name.
  "anistub",
  "anilist",
  "mod",
  "moderator",
  "official",
  "shasho",
  "staff",
  "support",
  "supportteam",
  "system",
]);
/** These also not as one word of a name. The others can be innocent there. */
const RESERVED_WORDS = [
  "admin",
  "administrator",
  "anibase",
  "anistub",
  "mod",
  "moderator",
  "official",
  "shasho", // Our Discord bot.
  "staff",
];

/** Letters and digits that pass for another letter. */
const LOOKALIKES: Record<string, string> = Object.fromEntries(
  Object.entries({
    a: "4@\u0430\u03b1\u0251",
    c: "\u0441",
    d: "\u0501",
    e: "3\u0435",
    i: "1!|l\u0456\u03b9\u0131",
    m: "\u043c",
    n: "\u0578",
    o: "0\u043e\u03bf",
    p: "\u0440",
    r: "\u0433",
    s: "5$\u0455",
    t: "7\u0442\u03c4",
    u: "\u03c5",
    y: "\u0443",
  }).flatMap(([letter, others]) => [...others].map((it) => [it, letter])),
);

/** How a name reads at a glance: "M0dérator" is "moderator". */
const readAs = (name: string) =>
  [...name.toLowerCase()]
    .map((letter) => LOOKALIKES[letter] ?? letter)
    .join("");

const RESERVED_READ = new Set([...RESERVED].map(readAs));
const RESERVED_WORD = new RegExp(
  `^(the|site|team)?(${RESERVED_WORDS.map(readAs).join("|")})(s|team)?$|${readAs("anistub")}|${readAs("moderator")}`,
);

// Only as the whole name: a "Cat owner" is fine.
const OWNER = /^(the|site)?owners?$/;

/** Whether a name could make people think that its owner runs the site. */
export function looksOfficial(name: string): boolean {
  const words = name
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .split(/[^\p{L}\p{N}@$!|]+/u);
  const whole = words.join("");
  return (
    RESERVED_READ.has(readAs(whole)) ||
    // As below, but what's in front can be a letter: "0wner!", "$ite owner".
    OWNER.test(readAs(whole.replace(/[\d@$!|]+$/, ""))) ||
    OWNER.test(readAs(whole.replace(/^[\d@$!|]+|[\d@$!|]+$/g, ""))) ||
    words.some(
      (word) =>
        RESERVED_WORD.test(readAs(word)) ||
        // "@Admin" and "Mod2", where those aren't letters in disguise.
        RESERVED_WORD.test(readAs(word.replace(/^[\d@$!|]+|[\d@$!|]+$/g, ""))),
    )
  );
}

/** A handle from a URL or form, or null if it can't be anyone's. */
export function parseHandle(value: unknown): string | null {
  const handle = typeof value === "string" ? value.trim().toLowerCase() : "";
  return HANDLE.test(handle) ? handle : null;
}

export function isFavoriteKind(value: unknown): value is FavoriteKind {
  return FAVORITE_KINDS.some((kind) => kind === value);
}

/** Makes the same thing for every kind of favorite. */
export const eachKind = <T>(make: (kind: FavoriteKind) => T) =>
  Object.fromEntries(
    FAVORITE_KINDS.map((kind) => [kind, make(kind)]),
  ) as Record<FavoriteKind, T>;

/**
 * Favorites can change while a form with them is open, by the button on a
 * character's page. Keeps those changes as well as the ones made in the form.
 */
export function mergeFavorites(
  /** What the form started with. */
  before: number[],
  chosen: number[],
  saved: number[],
): number[] {
  // Nothing changed in the form, so the order of what's saved counts too.
  if (chosen.join() === before.join()) return saved;
  const kept = chosen.filter(
    (id) => !before.includes(id) || saved.includes(id),
  );
  const added = saved.filter(
    (id) => !before.includes(id) && !chosen.includes(id),
  );
  return [...kept, ...added].slice(0, MAX_FAVORITES);
}

export function parsePicture(value: unknown): Picture {
  if (value === "login") return { from: "login" };
  const uploadId = /^upload:([\w-]{22})$/.exec(String(value))?.[1];
  if (uploadId) return { from: "upload", id: uploadId };
  const [, digits, galleryId] =
    /^character:(\d+)(?::([\w-]{22}))?$/.exec(String(value)) ?? [];
  const id = Number(digits);
  if (!isMediaId(id)) return { from: "initial" };
  return { from: "character", id, ...(galleryId && { galleryId }) };
}

export function pictureValue(picture: Picture): string {
  if (!("id" in picture)) return picture.from;
  const value = `${picture.from}:${picture.id}`;
  return "galleryId" in picture && picture.galleryId
    ? `${value}:${picture.galleryId}`
    : value;
}

/** Where an uploaded picture is. */
export const uploadHref = (id: string) => `/api/images/profile/${id}`;
/** Where a picture from a character's gallery is. */
export const galleryHref = (id: string) => `/api/images/character/${id}`;

const parseFavorites = (form: FormData, field: string): Favorites =>
  eachKind((kind) =>
    [...new Set(form.getAll(`${field}-${kind}`).map(Number))]
      .filter(isMediaId) // All of AniList's ids look the same.
      .slice(0, MAX_FAVORITES),
  );

/** A submitted profile, and what it had when the form was opened. */
export type ProfileInput = Profile & {
  favoritesBefore: Favorites;
  /** Whether they chose another picture than the form started with. */
  isNewPicture: boolean;
};

/** Checks a submitted profile form. */
export function parseProfile(form: FormData): ProfileInput | { error: string } {
  const handle = parseHandle(form.get("handle"));
  if (!handle) {
    return {
      error:
        "Usernames need 3 to 20 characters: letters, numbers and underscores.",
    };
  }
  if (looksOfficial(handle)) return { error: "That username is reserved." };

  const name = cleanText(form.get("name")).replace(/\s+/g, " ");
  const bio = cleanText(form.get("bio"));
  if ([...name].length > MAX_NAME) {
    return { error: `Keep your display name to ${MAX_NAME} characters.` };
  }
  if (looksOfficial(name)) {
    return {
      error:
        "That display name could make people think you run Anistub. Pick another.",
    };
  }
  if ([...bio].length > MAX_BIO) {
    return { error: `Keep your description to ${MAX_BIO} characters.` };
  }
  return {
    handle,
    name: name || handle,
    bio,
    picture: parsePicture(form.get("picture")),
    isNewPicture: form.get("picture") !== form.get("picture-before"),
    favorites: parseFavorites(form, "favorite"),
    favoritesBefore: parseFavorites(form, "favorite-before"),
    showList: form.get("showList") === "on",
    showCollection: form.get("showCollection") === "on",
  };
}

import { isAnimeId } from "./list.ts";

export const MAX_FAVORITES = 5;
export const MAX_BIO = 300;
export const MAX_NAME = 30;

export type Profile = {
  handle: string;
  name: string;
  bio: string;
  picture: Picture;
  /** Anime ids, best first. */
  favorites: number[];
  showList: boolean;
  showCollection: boolean;
};

/** The picture from Discord or Google, a collected character, or an initial. */
export type Picture =
  | { from: "login" }
  | { from: "character"; id: number }
  | { from: "initial" };

const HANDLE = /^[a-z0-9_]{3,20}$/;
// Names that would look like they speak for the site.
const RESERVED = new Set([
  "admin",
  "administrator",
  "anibase",
  "anilist",
  "mod",
  "moderator",
  "official",
  "staff",
  "support",
  "system",
]);

/** A handle from a URL or form, or null if it can't be anyone's. */
export function parseHandle(value: unknown): string | null {
  const handle = typeof value === "string" ? value.trim().toLowerCase() : "";
  return HANDLE.test(handle) ? handle : null;
}

export function parsePicture(value: unknown): Picture {
  if (value === "login") return { from: "login" };
  const id = Number(/^character:(\d+)$/.exec(String(value))?.[1]);
  return isAnimeId(id) ? { from: "character", id } : { from: "initial" };
}

export function pictureValue(picture: Picture): string {
  return picture.from === "character"
    ? `character:${picture.id}`
    : picture.from;
}

/** Drops control characters and ones that reorder or hide text. */
function cleanText(value: unknown): string {
  return String(value ?? "")
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(/[^\P{C}\n\u200d]/gu, "")
    .trim();
}

/** Checks a submitted profile form. */
export function parseProfile(form: FormData): Profile | { error: string } {
  const handle = parseHandle(form.get("handle"));
  if (!handle) {
    return {
      error:
        "Usernames need 3 to 20 characters: letters, numbers and underscores.",
    };
  }
  if (RESERVED.has(handle)) return { error: "That username is reserved." };

  const name = cleanText(form.get("name")).replace(/\s+/g, " ");
  const bio = cleanText(form.get("bio")).replace(/\n{3,}/g, "\n\n");
  if ([...name].length > MAX_NAME) {
    return { error: `Keep your display name to ${MAX_NAME} characters.` };
  }
  if ([...bio].length > MAX_BIO) {
    return { error: `Keep your description to ${MAX_BIO} characters.` };
  }
  const favorites = [...new Set(form.getAll("favorite").map(Number))].filter(
    isAnimeId,
  );
  return {
    handle,
    name: name || handle,
    bio,
    picture: parsePicture(form.get("picture")),
    favorites: favorites.slice(0, MAX_FAVORITES),
    showList: form.get("showList") === "on",
    showCollection: form.get("showCollection") === "on",
  };
}

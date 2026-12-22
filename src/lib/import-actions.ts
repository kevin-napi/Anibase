"use server";

import {
  AniListError,
  getAnimeByMalIds,
  getUserList,
  type UserListEntry,
} from "./anilist";
import { getCurrentUser } from "./auth";
import { displayTitle } from "./format";
import {
  countStatuses,
  fromAniList,
  importedDate,
  parseAniListName,
  parseBatch,
  type ImportResult,
} from "./import";
import { normalizeEntry } from "./list";
import { saveImported, type ImportedRow } from "./list-data";

type Failure = { error: string };

const SIGNED_OUT = { error: "You've been signed out. Sign in and try again." };
const FAILED = {
  error:
    "The import stopped. Anything already imported is safe; try again in a minute.",
};
const BUSY = { error: "AniList is busy right now. Try again in a minute." };
const NO_LIST = {
  error:
    "We couldn't find a public anime list for that name. Check the spelling, and that the AniList profile isn't private.",
};

function explain(error: unknown): Failure {
  if (error instanceof AniListError && error.status === 429) return BUSY;
  console.error("Could not import a list", error);
  return FAILED;
}

/** Entries that can be imported, and the titles of the ones that can't. */
function readUserList(list: UserListEntry[]) {
  const rows: ImportedRow[] = [];
  const missing: string[] = [];
  for (const { media, updatedAt, ...item } of list) {
    const entry = normalizeEntry(fromAniList(item), media.episodes);
    if (media.isAdult || !entry) {
      missing.push(displayTitle(media.title));
      continue;
    }
    rows.push({
      animeId: media.id,
      entry,
      updatedAt: importedDate((updatedAt ?? 0) * 1000),
    });
  }
  return { rows, missing };
}

export type Found = {
  name: string;
  counts: ReturnType<typeof countStatuses>;
};

export async function findAniListUser(input: string): Promise<Found | Failure> {
  if (!(await getCurrentUser())) return SIGNED_OUT;
  const name = parseAniListName(input);
  if (!name) return NO_LIST;
  try {
    const list = await getUserList(name);
    if (!list) return NO_LIST;
    const { rows } = readUserList(list);
    if (rows.length === 0) {
      return { error: "That AniList profile has no anime on its list yet." };
    }
    return { name, counts: countStatuses(rows.map((row) => row.entry)) };
  } catch (error) {
    return explain(error);
  }
}

export async function importFromAniList(
  input: string,
  replace: boolean,
): Promise<ImportResult | Failure> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;
  const name = parseAniListName(input);
  if (!name) return NO_LIST;
  try {
    const list = await getUserList(name);
    if (!list) return NO_LIST;
    const { rows, missing } = readUserList(list);
    return {
      ...(await saveImported(user.id, rows, replace === true)),
      missing,
    };
  } catch (error) {
    return explain(error);
  }
}

/** Takes up to BATCH_SIZE entries, or says how many seconds to wait first. */
export async function importMalBatch(
  input: unknown,
  replace: boolean,
): Promise<ImportResult | { retryIn: number } | Failure> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;
  const batch = parseBatch(input);
  if (!batch) return FAILED;
  try {
    const anime = await getAnimeByMalIds(batch.map((entry) => entry.malId));
    const rows: ImportedRow[] = [];
    const missing: string[] = [];
    for (const item of batch) {
      const match = anime.get(item.malId);
      const entry = match && normalizeEntry(item, match.episodes);
      if (!entry) {
        missing.push(item.title);
        continue;
      }
      rows.push({
        animeId: match.id,
        entry,
        updatedAt: importedDate(item.updatedAt),
      });
    }
    return {
      ...(await saveImported(user.id, rows, replace === true)),
      missing,
    };
  } catch (error) {
    if (error instanceof AniListError && error.status === 429) {
      return { retryIn: error.retryAfter };
    }
    return explain(error);
  }
}

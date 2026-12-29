"use server";

import {
  AniListError,
  getMediaByMalIds,
  getUserList,
  type UserListEntry,
} from "./anilist";
import { getCurrentUser } from "./auth";
import { partialDay } from "./finish-day";
import { displayTitle } from "./format";
import {
  countStatuses,
  fromAniList,
  importedDate,
  parseAniListName,
  parseBatch,
  type ImportResult,
} from "./import";
import { isMediaKind, isUnreleased, mediaLength, normalizeEntry } from "./list";
import { saveImported, type ImportedRow } from "./list-data";
import type { MediaKind } from "./types";

type Failure = { error: string };

const SIGNED_OUT = { error: "You've been signed out. Sign in and try again." };
const FAILED = {
  error:
    "The import stopped. Anything already imported is safe; try again in a minute.",
};
const BUSY = { error: "AniList is busy right now. Try again in a minute." };
const NO_LIST = {
  error:
    "We couldn't find a public list for that name. Check the spelling, and that the AniList profile isn't private.",
};

function explain(error: unknown): Failure {
  if (error instanceof AniListError && error.status === 429) return BUSY;
  console.error("Could not import a list", error);
  return FAILED;
}

/** Entries that can be imported, and the titles of the ones that can't. */
function readUserList(kind: MediaKind, list: UserListEntry[]) {
  const rows: ImportedRow[] = [];
  const missing: string[] = [];
  for (const { media, completedAt, updatedAt, ...item } of list) {
    const entry = normalizeEntry(
      fromAniList(item),
      mediaLength(kind, media),
      isUnreleased(media),
    );
    if (media.isAdult || !entry) {
      missing.push(displayTitle(media.title));
      continue;
    }
    rows.push({
      mediaId: media.id,
      entry,
      finishedOn: partialDay(
        completedAt?.year,
        completedAt?.month,
        completedAt?.day,
      ),
      updatedAt: importedDate((updatedAt ?? 0) * 1000),
    });
  }
  return { rows, missing };
}

/** How long the list someone just looked up can be used to import it. */
const KEEP_MS = 5 * 60_000;
const MAX_KEPT = 20;
const kept = new Map<string, { list: UserListEntry[]; until: number }>();

/**
 * Looking a list up and then importing it would read it from AniList twice.
 * On a server that doesn't have it, it's read again.
 */
async function loadUserList(
  kind: MediaKind,
  name: string,
): Promise<UserListEntry[] | null> {
  const now = Date.now();
  for (const [key, { until }] of kept) if (until <= now) kept.delete(key);
  const key = `${kind} ${name.toLowerCase()}`;
  const known = kept.get(key);
  if (known) return known.list;
  const list = await getUserList(kind, name);
  if (!list) return null;
  const [oldest] = kept.keys();
  if (kept.size >= MAX_KEPT) kept.delete(oldest);
  kept.set(key, { list, until: now + KEEP_MS });
  return list;
}

export type Found = {
  kind: MediaKind;
  name: string;
  counts: ReturnType<typeof countStatuses>;
};

export async function findAniListUser(
  kind: MediaKind,
  input: string,
): Promise<Found | Failure> {
  if (!(await getCurrentUser())) return SIGNED_OUT;
  const name = parseAniListName(input);
  if (!name || !isMediaKind(kind)) return NO_LIST;
  try {
    const list = await loadUserList(kind, name);
    if (!list) return NO_LIST;
    const { rows } = readUserList(kind, list);
    if (rows.length === 0) {
      return { error: `That AniList profile has no ${kind} on its list yet.` };
    }
    return { kind, name, counts: countStatuses(rows.map((row) => row.entry)) };
  } catch (error) {
    return explain(error);
  }
}

export async function importFromAniList(
  kind: MediaKind,
  input: string,
  replace: boolean,
): Promise<ImportResult | Failure> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;
  const name = parseAniListName(input);
  if (!name || !isMediaKind(kind)) return NO_LIST;
  try {
    const list = await loadUserList(kind, name);
    if (!list) return NO_LIST;
    const { rows, missing } = readUserList(kind, list);
    return {
      ...(await saveImported(user.id, kind, rows, replace === true)),
      missing,
    };
  } catch (error) {
    return explain(error);
  }
}

/** Takes up to BATCH_SIZE entries, or says how many seconds to wait first. */
export async function importMalBatch(
  kind: MediaKind,
  input: unknown,
  replace: boolean,
): Promise<ImportResult | { retryIn: number } | Failure> {
  const user = await getCurrentUser();
  if (!user) return SIGNED_OUT;
  const batch = parseBatch(input);
  if (!batch || !isMediaKind(kind)) return FAILED;
  try {
    const found = await getMediaByMalIds(
      kind,
      batch.map((entry) => entry.malId),
    );
    const rows: ImportedRow[] = [];
    const missing: string[] = [];
    for (const item of batch) {
      const match = found.get(item.malId);
      const entry =
        match &&
        normalizeEntry(item, mediaLength(kind, match), isUnreleased(match));
      if (!entry) {
        missing.push(item.title);
        continue;
      }
      rows.push({
        mediaId: match.id,
        entry,
        finishedOn: item.finishedOn,
        updatedAt: importedDate(item.updatedAt),
      });
    }
    return {
      ...(await saveImported(user.id, kind, rows, replace === true)),
      missing,
    };
  } catch (error) {
    if (error instanceof AniListError && error.status === 429) {
      return { retryIn: error.retryAfter };
    }
    return explain(error);
  }
}

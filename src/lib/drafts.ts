// Unsent messages, kept for this tab in case the page goes away.

const PREFIX = "anistub:draft:";

/** Until the next page loads, so that nothing typed meanwhile is kept. */
let isLeaving = false;

export const draftKey = (viewerId: string, otherId: string) =>
  `${PREFIX}${viewerId}:${otherId}`;

export function readDraft(key: string) {
  try {
    return sessionStorage.getItem(key) ?? "";
  } catch {
    return ""; // Some browsers are set to keep nothing.
  }
}

export function saveDraft(key: string, text: string) {
  try {
    if (text && !isLeaving) sessionStorage.setItem(key, text);
    else sessionStorage.removeItem(key);
  } catch {
    // It's still in the field.
  }
}

/** For when someone signs out: the next person may use the same tab. */
export function forgetDrafts() {
  isLeaving = true;
  try {
    for (const key of Object.keys(sessionStorage)) {
      if (key.startsWith(PREFIX)) sessionStorage.removeItem(key);
    }
  } catch {
    // Then there are none.
  }
}

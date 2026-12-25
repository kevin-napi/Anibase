/**
 * Keeps track of how much more AniList lets us ask. It allows 30 requests a
 * minute for the whole site, says how many are left in every answer, and
 * refuses everything for a while when it's one too many.
 */

const MINUTE = 60_000;
const PER_MINUTE = 30;
/** What to leave for opening pages when something can wait. */
const RESERVE = 10;
/** The same for what nobody waits for, so that searches still work too. */
const BIG_RESERVE = 20;

/** Whether something can wait: not at all, for pages, or for searches too. */
export type Patience = "none" | "some" | "most";

export class Allowance {
  private left = PER_MINUTE;
  /** When there are 30 again. */
  private fullAt = 0;
  private hasAnswer = false;
  private pausedUntil = 0;

  /** Starts a new minute if the last one is over. */
  private refill(now: number) {
    if (now < this.fullAt) return;
    this.left = PER_MINUTE;
    this.fullAt = now + MINUTE;
    this.hasAnswer = false;
  }

  /** Reads the headers of an answer. */
  update(headers: Headers, now = Date.now()) {
    const header = headers.get("x-ratelimit-remaining");
    if (header === null) return;
    this.refill(now);
    // AniList's minute began somewhere before its first answer.
    if (!this.hasAnswer) this.fullAt = now + MINUTE;
    this.hasAnswer = true;
    // Never more than we counted: answers can arrive in another order, and
    // don't know of requests that are still on their way.
    this.left = Math.min(this.left, Number(header));
  }

  /** Stops asking for so many seconds. Asking anyway would make it longer. */
  pause(seconds: number, now = Date.now()) {
    this.pausedUntil = Math.max(this.pausedUntil, now + seconds * 1000);
  }

  /** Seconds to wait before a request of this size, or 0 to go ahead. */
  wait(cost: number, patience: Patience, now = Date.now()): number {
    if (now < this.pausedUntil) {
      return Math.ceil((this.pausedUntil - now) / 1000);
    }
    if (patience === "none" || now >= this.fullAt) return 0;
    const reserve = patience === "most" ? BIG_RESERVE : RESERVE;
    return this.left - cost >= reserve
      ? 0
      : Math.ceil((this.fullAt - now) / 1000);
  }

  /** Counts a request right away, as others may ask before its answer. */
  spend(cost: number, now = Date.now()) {
    this.refill(now);
    this.left -= cost;
  }
}

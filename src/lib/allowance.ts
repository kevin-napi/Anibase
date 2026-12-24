/**
 * Keeps track of how much more AniList lets us ask. It allows 30 requests a
 * minute for the whole site, says how many are left in every answer, and
 * refuses everything for a while when it's one too many.
 */

const MINUTE = 60_000;
/** What to leave for opening pages when something can wait. */
const RESERVE = 10;

export class Allowance {
  private left = Infinity;
  private toldAt = 0;
  private pausedUntil = 0;

  /** Reads the headers of an answer. */
  update(headers: Headers, now = Date.now()) {
    const left = headers.get("x-ratelimit-remaining");
    if (left === null) return;
    this.left = Number(left);
    this.toldAt = now;
  }

  /** Stops asking for so many seconds. Asking anyway would make it longer. */
  pause(seconds: number, now = Date.now()) {
    this.pausedUntil = Math.max(this.pausedUntil, now + seconds * 1000);
  }

  /** Seconds to wait before a request of this size, or 0 to go ahead. */
  wait(cost: number, canWait: boolean, now = Date.now()): number {
    if (now < this.pausedUntil) {
      return Math.ceil((this.pausedUntil - now) / 1000);
    }
    const fullAgainAt = this.toldAt + MINUTE;
    if (!canWait || now >= fullAgainAt) return 0;
    return this.left - cost >= RESERVE
      ? 0
      : Math.ceil((fullAgainAt - now) / 1000);
  }

  /** Counts a request right away, as others may ask before its answer. */
  spend(cost: number) {
    this.left -= cost;
  }
}

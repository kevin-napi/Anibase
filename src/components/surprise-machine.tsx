import type { MediaKind } from "@/lib/types";

/**
 * A ticket machine that prints a ticket to a random title. The server chooses,
 * at an address of its own: see lib/surprise.ts. It's not a <Link>, as those
 * remember where that address led and would open the same title again.
 */
export function SurpriseMachine({ kind }: { kind: MediaKind }) {
  return (
    <a
      href={`/${kind}/surprise`}
      rel="nofollow"
      className="group block w-40 shrink-0 rounded-xl sm:w-64"
    >
      <span className="block rounded-xl bg-town px-3 pt-3 pb-3 dark:bg-line">
        <span className="block h-2 rounded-full bg-ink dark:bg-page" />
      </span>
      {/* Hides the part of the ticket that is still inside. */}
      <span className="-mt-4 block overflow-hidden px-5 pb-1 sm:px-7">
        <span className="paper-shadow block -translate-y-2 transition-transform duration-300 group-hover:translate-y-0 group-active:translate-y-1">
          <span className="block rounded-b-lg bg-sun px-2 pt-5 pb-3 text-center text-ink">
            <span className="block font-display text-base leading-tight font-extrabold sm:text-2xl">
              Surprise me
            </span>
            <span className="mt-1.5 block border-t-2 border-dashed border-ink/35 pt-1.5 text-xs font-semibold sm:text-sm">
              To: a good {kind}
            </span>
          </span>
        </span>
      </span>
    </a>
  );
}

"use client";

import {
  createContext,
  useContext,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import { undoWatchedEpisode } from "@/lib/list-actions";

type Tear = {
  animeId: number;
  title: string;
  episode: number;
  completed: boolean;
};

const TearContext = createContext<(tear: Tear) => void>(() => {});

/** Call with an episode that was just marked watched, to offer an undo. */
export const useOfferUndo = () => useContext(TearContext);

/**
 * Shows an undo bar for episodes torn off inside it. It's separate from the
 * tickets because the last episode moves its ticket to another tab.
 */
export function UndoTear({ children }: { children: ReactNode }) {
  // Newest last, so several tears can be undone one after another.
  const [tears, setTears] = useState<Tear[]>([]);
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();
  const last = tears.at(-1);

  function offer(tear: Tear) {
    setTears((current) => [...current, tear]);
    setError("");
  }

  function undo({ animeId, episode }: Tear) {
    startTransition(async () => {
      const result = await undoWatchedEpisode(animeId, episode).catch(() => ({
        error: "We couldn't reach Anibase. Check your connection.",
      }));
      setError(result.error ?? "");
      if (!result.error) setTears((current) => current.slice(0, -1));
    });
  }

  let message = "";
  if (last) {
    message = `${last.title}: episode ${last.episode} watched`;
    if (last.completed) message += ", moved to Completed";
  }

  return (
    <TearContext value={offer}>
      {children}
      <div
        className={
          last
            ? "fixed inset-x-4 bottom-4 z-20 mx-auto flex max-w-xl items-center gap-1 rounded-lg bg-paper p-2 pl-4 text-ink shadow-lg"
            : "sr-only"
        }
      >
        <p role="status" className="line-clamp-3 min-w-0 flex-1 text-sm">
          {error || message}
        </p>
        {last && (
          <>
            <button
              disabled={isPending}
              onClick={() => undo(last)}
              className="rounded-md px-3 py-2 font-semibold hover:bg-ink hover:text-paper focus-visible:-outline-offset-2! focus-visible:outline-ink! disabled:opacity-60"
            >
              Undo
            </button>
            <button
              disabled={isPending}
              onClick={() => {
                setTears([]);
                setError("");
              }}
              className="rounded-md px-3 py-2 text-sm hover:bg-ink hover:text-paper focus-visible:-outline-offset-2! focus-visible:outline-ink! disabled:opacity-60"
            >
              Dismiss
            </button>
          </>
        )}
      </div>
    </TearContext>
  );
}

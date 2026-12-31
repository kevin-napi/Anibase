"use client";

import {
  createContext,
  useContext,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import { UNITS } from "@/lib/list";
import { undoFinish } from "@/lib/list-actions";
import type { MediaKind } from "@/lib/types";
import { useOnLeave } from "./use-on-leave";
import { useSettledClicks } from "./use-settled-clicks";

type Tear = {
  kind: MediaKind;
  mediaId: number;
  title: string;
  progress: number;
  completed: boolean;
};

const TearContext = createContext<(tear: Tear) => void>(() => {});

/** Call with an episode or chapter that was just finished, to offer an undo. */
export const useOfferUndo = () => useContext(TearContext);

/**
 * Shows an undo bar for stubs torn off inside it. It's separate from the
 * tickets because finishing a series moves its ticket to another tab.
 */
export function UndoTear({ children }: { children: ReactNode }) {
  // Newest last, so several tears can be undone one after another.
  const [tears, setTears] = useState<Tear[]>([]);
  const [error, setError] = useState("");
  useOnLeave(() => {
    setTears([]);
    setError("");
  });
  const [isPending, startTransition] = useTransition();
  const last = tears.at(-1);
  // On phones it can show up right below a finger.
  const ignoreEarly = useSettledClicks(last);

  function offer(tear: Tear) {
    setTears((current) => [...current, tear]);
    setError("");
  }

  function undo({ mediaId, progress }: Tear) {
    startTransition(async () => {
      const result = await undoFinish(mediaId, progress).catch(() => ({
        error: "We couldn't reach Anistub. Check your connection.",
      }));
      setError(result.error ?? "");
      if (!result.error) setTears((current) => current.slice(0, -1));
    });
  }

  let message = "";
  if (last) {
    const { unit, done } = UNITS[last.kind];
    message = `${last.title}: ${unit} ${last.progress} ${done}`;
    if (last.completed) message += ", moved to Completed";
  }

  return (
    <TearContext value={offer}>
      {children}
      <div
        onClickCapture={ignoreEarly}
        className={
          last
            ? "fixed inset-x-4 bottom-4 z-20 mx-auto flex max-w-xl items-center gap-1 rounded-lg bg-fg p-2 pl-4 text-page shadow-lg"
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
              className="rounded-md px-3 py-2 font-semibold hover:bg-page hover:text-fg focus-visible:-outline-offset-2! focus-visible:outline-page! disabled:opacity-60"
            >
              Undo
            </button>
            <button
              disabled={isPending}
              onClick={() => {
                setTears([]);
                setError("");
              }}
              className="rounded-md px-3 py-2 text-sm hover:bg-page hover:text-fg focus-visible:-outline-offset-2! focus-visible:outline-page! disabled:opacity-60"
            >
              Dismiss
            </button>
          </>
        )}
      </div>
    </TearContext>
  );
}

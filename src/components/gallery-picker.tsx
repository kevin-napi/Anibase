"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import {
  chooseCharacterPicture,
  deleteGalleryPicture,
} from "@/lib/gallery-actions";
import { GALLERY_GRID } from "./gallery-grid";
import { useOnLeave } from "./use-on-leave";

type Props = {
  characterId: number;
  name: string;
  /** Their profile picture: "" is the one from AniList, null is none of these. */
  current: string | null;
  canUse: boolean;
  /** Choosing one of these deletes it. */
  hasUpload: boolean;
  pictures: {
    id: string;
    src: string;
    canRemove: boolean;
    /** Who added it, for staff. */
    by: string | null;
  }[];
};

export function GalleryPicker({
  characterId,
  name,
  current,
  canUse,
  hasUpload,
  pictures,
}: Props) {
  const [chosen, setChosen] = useState(current);
  // Follows their picture when it changes, here or elsewhere.
  const [lastCurrent, setLastCurrent] = useState(current);
  if (current !== lastCurrent) {
    setLastCurrent(current);
    setChosen(current);
  }
  const [message, setMessage] = useState("");
  const [isPending, startTransition] = useTransition();
  const messageRef = useRef<HTMLParagraphElement>(null);
  useOnLeave(() => {
    setChosen(current);
    setMessage("");
  });
  // It may have been removed meanwhile.
  const isThere = pictures.some(({ id }) => id === chosen);

  function run(action: () => Promise<{ error?: string }>, done: string) {
    if (isPending) return;
    setMessage("");
    startTransition(async () => {
      const { error } = await action().catch(() => ({
        error: "We couldn't reach Anistub. Check your connection.",
      }));
      setMessage(error ?? done);
      // The button that was pressed may be about to go.
      if (!error) messageRef.current?.focus();
    });
  }

  function remove(id: string) {
    const question = `Remove this picture of ${name}? It's deleted for good, and whoever uses it gets the one from AniList.`;
    if (!isPending && window.confirm(question)) {
      run(() => deleteGalleryPicture(id), "Done. The picture is gone.");
    }
  }

  return (
    <div className={pictures.length > 0 ? "mt-5" : undefined}>
      <div
        role={canUse && pictures.length > 0 ? "radiogroup" : undefined}
        aria-label={
          canUse && pictures.length > 0 ? `Pictures of ${name}` : undefined
        }
      >
        <ul className={GALLERY_GRID}>
          {pictures.map(({ id, src, canRemove, by }, index) => {
            const label = `Picture ${index + 1} of ${name}`;
            const picture = (
              <Image
                src={src}
                alt={canUse ? "" : label}
                fill
                sizes="(min-width: 640px) 170px, 30vw"
                className="object-cover"
              />
            );
            const frame =
              "relative block aspect-[9/14] overflow-hidden rounded-lg bg-panel";
            return (
              <li key={id}>
                {canUse ? (
                  <label
                    className={`${frame} cursor-pointer ring-accent has-checked:ring-4 has-focus-visible:outline-2 has-focus-visible:outline-offset-4 has-focus-visible:outline-fg`}
                  >
                    <input
                      type="radio"
                      name={`picture-${characterId}`}
                      aria-label={
                        id === current ? `${label}, your picture now` : label
                      }
                      checked={id === chosen}
                      onChange={() => setChosen(id)}
                      className="peer sr-only"
                    />
                    {picture}
                    <span
                      aria-hidden
                      className="absolute top-1.5 right-1.5 hidden size-6 place-items-center rounded-full bg-accent font-bold text-ink peer-checked:grid"
                    >
                      ✓
                    </span>
                  </label>
                ) : (
                  <div className={frame}>{picture}</div>
                )}
                {by && (
                  <p className="mt-1 truncate text-sm text-muted">
                    by{" "}
                    <Link
                      href={`/u/${by}`}
                      className="underline hover:text-accent-ink"
                    >
                      @{by}
                    </Link>
                  </p>
                )}
                {canRemove && (
                  <button
                    type="button"
                    aria-disabled={isPending}
                    onClick={() => remove(id)}
                    className="mt-1 py-1 text-sm underline hover:text-accent-ink aria-disabled:opacity-60"
                  >
                    Remove<span className="sr-only"> {label}</span>
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </div>
      {canUse && isThere && chosen !== current && (
        <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
          <button
            type="button"
            aria-disabled={isPending}
            onClick={() =>
              run(
                () => chooseCharacterPicture(characterId, chosen || null),
                "Done. It's your profile picture now.",
              )
            }
            className="rounded-md bg-accent px-4 py-2 font-semibold text-ink hover:bg-fg hover:text-page aria-disabled:opacity-60"
          >
            Use as my picture
          </button>
          {hasUpload && (
            <p className="text-sm text-muted">
              This deletes the picture you uploaded.
            </p>
          )}
        </div>
      )}
      <p
        ref={messageRef}
        tabIndex={-1}
        role="status"
        className="mt-3 empty:sr-only"
      >
        {message}
      </p>
    </div>
  );
}

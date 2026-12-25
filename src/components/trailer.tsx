"use client";

import Image from "next/image";
import { useLayoutEffect, useState } from "react";

type Props = {
  /** YouTube's id of the video. */
  id: string;
  title: string;
  image: string | null;
};

/** Always the same function, or it takes the focus back on every render. */
function focus(frame: HTMLIFrameElement | null) {
  frame?.focus({ preventScroll: true });
}

/** A trailer. Nothing comes from YouTube until someone presses play. */
export function Trailer({ id, title, image }: Props) {
  const [isPlaying, setIsPlaying] = useState(false);

  // Next.js keeps a page around, only hidden, after someone leaves it. The
  // sound would go on.
  useLayoutEffect(() => () => setIsPlaying(false), []);

  return (
    <div className="relative aspect-video overflow-hidden rounded-lg bg-ink shadow-[0_3px_0_var(--color-line)]">
      {isPlaying ? (
        <iframe
          // The button that had the focus is gone.
          ref={focus}
          src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1&rel=0`}
          title={`Trailer of ${title}`}
          allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
          // YouTube only plays when it knows the site.
          referrerPolicy="strict-origin-when-cross-origin"
          className="absolute inset-0 size-full"
        />
      ) : (
        <button
          type="button"
          onClick={() => setIsPlaying(true)}
          className="group absolute inset-0 size-full cursor-pointer outline-none!"
        >
          {image && (
            <Image
              src={image}
              alt=""
              fill
              sizes="(min-width: 1280px) 645px, 100vw"
              className="object-cover"
            />
          )}
          <span className="absolute inset-0 bg-linear-to-t from-ink/70 to-ink/10" />
          <span className="absolute bottom-4 left-4 flex items-center gap-3 rounded-md bg-accent px-4 py-2.5 font-semibold text-ink outline-offset-4 outline-white group-hover:bg-white group-focus-visible:outline-3 sm:bottom-5 sm:left-5">
            <svg viewBox="0 0 12 14" className="h-4 fill-current" aria-hidden>
              <path d="M0 0v14l12-7z" />
            </svg>
            Play the trailer
          </span>
        </button>
      )}
    </div>
  );
}

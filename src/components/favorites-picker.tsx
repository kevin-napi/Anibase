"use client";

import Image from "next/image";
import { useState, useTransition } from "react";
import { MAX_FAVORITES } from "@/lib/profile";
import { findAnime, type AnimeOption } from "@/lib/profile-actions";

const SMALL_BUTTON =
  "rounded-md border border-line px-3 py-1.5 text-sm font-semibold hover:border-accent hover:text-accent-ink disabled:opacity-40";

/** Search for anime and put up to five in order. */
export function FavoritesPicker({ initial }: { initial: AnimeOption[] }) {
  const [chosen, setChosen] = useState(initial);
  const [query, setQuery] = useState("");
  const [options, setOptions] = useState<AnimeOption[]>([]);
  const [message, setMessage] = useState("");
  const [isPending, startTransition] = useTransition();
  const isFull = chosen.length >= MAX_FAVORITES;

  function search() {
    startTransition(async () => {
      const result = await findAnime(query).catch(() => ({
        error: "We couldn't reach Anibase. Check your connection.",
      }));
      const found = "options" in result ? result.options : [];
      setOptions(found);
      setMessage(
        "error" in result
          ? result.error
          : found.length === 0
            ? "No anime match that title."
            : "",
      );
    });
  }

  function moveUp(index: number) {
    const next = [...chosen];
    [next[index - 1], next[index]] = [next[index], next[index - 1]];
    setChosen(next);
  }

  return (
    <fieldset>
      <legend className="font-semibold">
        Top {MAX_FAVORITES} favorite anime
      </legend>
      <ol className="mt-3 space-y-2">
        {chosen.map((anime, index) => (
          <li
            key={anime.id}
            className="flex items-center gap-3 rounded-lg bg-panel p-2 pr-3"
          >
            <input type="hidden" name="favorite" value={anime.id} />
            <span className="w-6 text-center font-display text-xl font-extrabold text-accent-ink">
              {index + 1}
            </span>
            <Cover image={anime.image} />
            <span className="line-clamp-2 min-w-0 flex-1">{anime.title}</span>
            <button
              type="button"
              disabled={index === 0}
              onClick={() => moveUp(index)}
              aria-label={`Move ${anime.title} up`}
              className={SMALL_BUTTON}
            >
              Up
            </button>
            <button
              type="button"
              onClick={() =>
                setChosen(chosen.filter((item) => item.id !== anime.id))
              }
              aria-label={`Remove ${anime.title}`}
              className={SMALL_BUTTON}
            >
              Remove
            </button>
          </li>
        ))}
      </ol>
      {isFull ? (
        <p className="mt-3 text-sm text-muted">
          That&apos;s all {MAX_FAVORITES}. Remove one to add another.
        </p>
      ) : (
        <>
          <div className="mt-3 flex gap-3">
            <input
              type="search"
              value={query}
              maxLength={100}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== "Enter") return;
                event.preventDefault(); // Don't submit the whole form.
                search();
              }}
              aria-label="Find a favorite anime"
              placeholder="Find an anime"
              className="min-w-0 flex-1 rounded-md border border-line bg-panel px-3 py-2 placeholder:text-muted"
            />
            <button
              type="button"
              disabled={isPending || !query.trim()}
              onClick={search}
              className="rounded-md border border-line px-4 py-2 font-semibold hover:border-accent hover:text-accent-ink disabled:opacity-40"
            >
              Find
            </button>
          </div>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {options
              .filter(({ id }) => !chosen.some((item) => item.id === id))
              .map((anime) => (
                <li key={anime.id}>
                  <button
                    type="button"
                    onClick={() => setChosen([...chosen, anime])}
                    className="flex w-full items-center gap-3 rounded-lg border border-line p-2 text-left hover:border-accent"
                  >
                    <Cover image={anime.image} />
                    <span className="line-clamp-2 min-w-0 flex-1 text-sm">
                      {anime.title}
                    </span>
                    <span className="pr-2 text-sm font-semibold text-accent-ink">
                      Add
                    </span>
                  </button>
                </li>
              ))}
          </ul>
        </>
      )}
      <p role="status" className="mt-2 text-sm">
        {message}
      </p>
    </fieldset>
  );
}

function Cover({ image }: { image: string | null }) {
  return (
    <span className="relative h-14 w-10 shrink-0 overflow-hidden rounded bg-line">
      {image && (
        <Image src={image} alt="" fill sizes="40px" className="object-cover" />
      )}
    </span>
  );
}

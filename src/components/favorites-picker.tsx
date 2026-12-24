"use client";

import Image from "next/image";
import { useRef, useState, useTransition } from "react";
import {
  FAVORITE_NAMES,
  MAX_FAVORITES,
  mergeFavorites,
  type FavoriteKind,
} from "@/lib/profile";
import { findFavorites, type FavoriteOption } from "@/lib/profile-actions";
import { useOnLeave } from "./use-on-leave";

const SMALL_BUTTON =
  "rounded-md border border-line px-3 py-1.5 text-sm font-semibold hover:border-accent hover:text-accent-ink disabled:opacity-40";

const ONE: Record<FavoriteKind, string> = {
  anime: "an anime",
  manga: "a manga",
  characters: "a character",
  voices: "a voice actor",
};

type Props = {
  kind: FavoriteKind;
  saved: FavoriteOption[];
  /** Also the ones that AniList doesn't have any more. Saving drops those. */
  savedIds: number[];
};

/** Search for favorites of one kind and put up to five in order. */
export function FavoritesPicker({ kind, saved, savedIds }: Props) {
  const [chosen, setChosen] = useState(saved);
  // The same array as `chosen` until something changes here.
  const [start, setStart] = useState(saved);
  const [before, setBefore] = useState(savedIds);
  const [query, setQuery] = useState("");
  const [options, setOptions] = useState<FavoriteOption[]>([]);
  const [message, setMessage] = useState("");
  useOnLeave(() => setMessage(""));
  const [isPending, startTransition] = useTransition();
  const list = useRef<HTMLOListElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const gone = savedIds.length - saved.length;
  const isFull = chosen.length >= MAX_FAVORITES;
  const name = `favorite ${FAVORITE_NAMES[kind]}`;

  // This page stays around, hidden, while people visit others. If they changed
  // a favorite there, that goes together with what they were doing here.
  if (before.join() !== savedIds.join()) {
    const known = new Map([...chosen, ...saved].map((item) => [item.id, item]));
    const ids = mergeFavorites(
      before,
      chosen.map(({ id }) => id),
      savedIds,
    );
    setBefore(savedIds);
    setStart(saved);
    setChosen(
      chosen === start ? saved : ids.flatMap((id) => known.get(id) ?? []),
    );
  }

  function search() {
    startTransition(async () => {
      const result = await findFavorites(kind, query).catch(() => ({
        error: "We couldn't reach Anistub. Check your connection.",
      }));
      const found = "options" in result ? result.options : [];
      setOptions(found);
      setMessage(
        "error" in result
          ? result.error
          : found.length === 0
            ? "Nothing matches that name."
            : "",
      );
    });
  }

  function add(item: FavoriteOption) {
    setChosen([...chosen, item]);
    setMessage(`Added ${item.name}. Save your profile to keep it.`);
    // The button that was used is gone, and so is the field once it's full.
    if (chosen.length + 1 < MAX_FAVORITES) field.current?.focus();
    else list.current?.focus();
  }

  function remove(item: FavoriteOption) {
    setChosen(chosen.filter(({ id }) => id !== item.id));
    setMessage(`Removed ${item.name}.`);
    list.current?.focus();
  }

  function moveUp(index: number) {
    const next = [...chosen];
    [next[index - 1], next[index]] = [next[index], next[index - 1]];
    setChosen(next);
    setMessage(`${chosen[index].name} is now number ${index}.`);
    if (index === 1) list.current?.focus(); // Its button is switched off now.
  }

  return (
    // Without min-w-0, a fieldset gets as wide as its longest name.
    <fieldset className="min-w-0">
      <legend className="font-semibold first-letter:uppercase">{name}</legend>
      {before.map((id) => (
        <input
          key={id}
          type="hidden"
          name={`favorite-before-${kind}`}
          value={id}
        />
      ))}
      <ol
        ref={list}
        tabIndex={-1}
        aria-label={`Your ${name}`}
        className="mt-3 space-y-2 empty:mt-0"
      >
        {chosen.map((item, index) => (
          <li
            key={item.id}
            className="flex items-center gap-3 rounded-lg bg-panel p-2 pr-3"
          >
            <input type="hidden" name={`favorite-${kind}`} value={item.id} />
            <span className="w-6 text-center font-display text-xl font-extrabold text-accent-ink">
              {index + 1}
            </span>
            <Option item={item} />
            <button
              type="button"
              disabled={index === 0}
              onClick={() => moveUp(index)}
              aria-label={`Move ${item.name} up`}
              className={SMALL_BUTTON}
            >
              Up
            </button>
            <button
              type="button"
              onClick={() => remove(item)}
              aria-label={`Remove ${item.name}`}
              className={SMALL_BUTTON}
            >
              Remove
            </button>
          </li>
        ))}
      </ol>
      {gone > 0 && (
        <p className="mt-3 text-sm text-muted">
          AniList doesn&apos;t have {gone} of your favorites any more. Save your
          profile to make room for {gone === 1 ? "another" : "others"}.
        </p>
      )}
      {isFull ? (
        <p className="mt-3 text-sm text-muted">
          That&apos;s all {MAX_FAVORITES}. Remove one to add another.
        </p>
      ) : (
        <>
          <div className="mt-3 flex gap-3">
            <input
              ref={field}
              type="search"
              value={query}
              maxLength={100}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== "Enter") return;
                event.preventDefault(); // Don't submit the whole form.
                if (query.trim() && !isPending) search();
              }}
              aria-label={`Find ${ONE[kind]}`}
              placeholder={`Find ${ONE[kind]}`}
              className="min-w-0 flex-1 rounded-md border border-line bg-panel px-3 py-2 placeholder:text-muted"
            />
            <button
              type="button"
              disabled={isPending || !query.trim()}
              onClick={search}
              className="rounded-md border border-line px-4 py-2 font-semibold hover:border-accent hover:text-accent-ink disabled:opacity-40"
            >
              Find<span className="sr-only"> {ONE[kind]}</span>
            </button>
          </div>
          <ul className="mt-3 grid gap-2 empty:mt-0 sm:grid-cols-2">
            {options
              .filter(({ id }) => !chosen.some((item) => item.id === id))
              .map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => add(item)}
                    className="flex w-full items-center gap-3 rounded-lg border border-line p-2 text-left text-sm hover:border-accent"
                  >
                    <Option item={item} />
                    <span className="pr-2 font-semibold text-accent-ink">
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

function Option({ item: { name, note, image } }: { item: FavoriteOption }) {
  return (
    <>
      <span className="relative h-14 w-10 shrink-0 overflow-hidden rounded bg-line">
        {image && (
          <Image
            src={image}
            alt=""
            fill
            sizes="40px"
            className="object-cover"
          />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 wrap-anywhere">{name}</span>
        {note && (
          <span className="block truncate text-sm text-muted">{note}</span>
        )}
      </span>
    </>
  );
}

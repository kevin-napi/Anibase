"use client";

import Form from "next/form";
import Link from "next/link";
import {
  useRef,
  useState,
  type FocusEvent,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { findHref, MAX_QUERY, PLACES } from "@/lib/search";
import { BoardIcon } from "./board-icon";

const ROW =
  "group flex min-h-11 items-center gap-3 overflow-hidden rounded-lg pl-2 outline-offset-0! hover:bg-page focus-visible:bg-page";
const STUB =
  "grid w-14 shrink-0 place-items-center self-stretch border-l-2 border-dashed border-ink/35 bg-accent text-sm font-semibold text-ink";

/** Pages that are only here, not in the menu. */
const PAGES = [
  {
    icon: "characters",
    href: "/characters",
    label: "Popular characters",
    note: "Who everyone has as a favorite",
  },
  {
    icon: "voices",
    href: "/voice-actors",
    label: "Voice actors",
    note: "And everyone they have played",
  },
];

/**
 * The search box in the header. Its panel offers where to search. It doesn't
 * search while someone types: AniList's request limit is for the whole site.
 */
export function HeaderSearch() {
  // A copy of what the box says. The box keeps its own text, as people can
  // type before this code has loaded.
  const [query, setQuery] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const isEmpty = query.trim() === "";

  function closeWhenLeft(event: FocusEvent) {
    if (!box.current?.contains(event.relatedTarget)) setIsOpen(false);
  }

  function open() {
    setQuery(input.current?.value ?? "");
    setIsOpen(true);
  }

  function leave() {
    setIsOpen(false);
    input.current?.blur(); // Puts away a phone's keyboard.
  }

  function submit(event: FormEvent) {
    if (!input.current?.value.trim()) event.preventDefault();
    else leave();
  }

  function move(event: KeyboardEvent) {
    // Keys that pick a word in a Japanese keyboard aren't for the panel.
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape" && isOpen) {
      event.preventDefault(); // Keeps what was typed.
      input.current?.focus();
      setIsOpen(false);
      return;
    }
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    if (!isOpen) return open();
    const stops = [input.current, ...box.current!.querySelectorAll("a")];
    const at = stops.indexOf(document.activeElement as HTMLInputElement);
    stops[(at + step + stops.length) % stops.length]?.focus();
  }

  return (
    <div
      ref={box}
      onBlur={closeWhenLeft}
      onKeyDown={move}
      className="relative order-last w-full sm:order-none sm:w-auto sm:min-w-36 sm:flex-1 lg:max-w-104"
    >
      <Form action="/find" role="search" onSubmit={submit}>
        <input
          ref={input}
          type="search"
          name="q"
          onChange={(event) => {
            setQuery(event.target.value);
            // Escape empties a closed box, which shouldn't open it.
            if (event.target.value) setIsOpen(true);
          }}
          onFocus={open}
          onClick={open}
          maxLength={MAX_QUERY}
          autoComplete="off"
          aria-label="Search anime, manga, characters, voices and the forum"
          placeholder="Search anime, characters, voices…"
          className="w-full rounded-md bg-panel px-3 py-2 text-fg text-ellipsis placeholder:text-muted"
        />
      </Form>
      {isOpen && (
        <div
          // Focus stays in the box while clicking, or the panel would be gone
          // before the click lands: Safari doesn't focus links.
          onMouseDown={(event) => event.preventDefault()}
          className="absolute top-full left-0 z-20 mt-2.5 max-h-[70vh] w-full min-w-72 overflow-y-auto rounded-xl bg-panel p-2 text-fg shadow-[0_4px_0_var(--color-line),0_14px_34px_rgb(15_47_71/0.28)]"
        >
          {isEmpty ? (
            <>
              <p className="px-2 pt-1 pb-2 text-sm text-muted">
                Or have a look around
              </p>
              <ul className="space-y-1">
                {PAGES.map(({ icon, href, label, note }) => (
                  <li key={href}>
                    <Link href={href} onClick={leave} className={ROW}>
                      <BoardIcon board={icon} isSmall />
                      <span className="min-w-0 flex-1 py-2 leading-tight">
                        <span className="block font-semibold">{label}</span>
                        <span className="text-sm text-muted">{note}</span>
                      </span>
                      <span aria-hidden className={STUB}>
                        Go
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <ul className="space-y-1">
              {[{ id: "everything", label: "", path: "/find" }, ...PLACES].map(
                ({ id, label, path }) => (
                  <li key={id}>
                    <Link
                      href={findHref(query, path)}
                      // The address changes with every letter.
                      prefetch={false}
                      onClick={leave}
                      className={`${ROW} ${label ? "" : "bg-page ring-2 ring-accent ring-inset"}`}
                    >
                      <BoardIcon board={id} isSmall />
                      <span className="min-w-0 flex-1 truncate py-2">
                        <b>{query.trim()}</b> in{" "}
                        {id === "forum" ? "the Forum" : label || "everything"}
                      </span>
                      {!label && (
                        <span aria-hidden className={STUB}>
                          Enter
                        </span>
                      )}
                    </Link>
                  </li>
                ),
              )}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

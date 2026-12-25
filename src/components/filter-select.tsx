"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { matchOptions, type Option, type OptionGroup } from "@/lib/options";

const ANY: Option = { value: "", label: "Any" };

type Props = {
  name: string;
  label: string;
  value?: string;
  /** Without "Any". */
  required?: boolean;
  groups: OptionGroup[];
  inputMode?: "numeric";
  className?: string;
};

/** A dropdown that people can type in, for use in a form. */
export function FilterSelect({
  name,
  label,
  value = "",
  required = false,
  groups,
  inputMode,
  className = "",
}: Props) {
  const id = useId();
  const fieldRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [chosen, setChosen] = useState(value);
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [active, setActive] = useState(0);

  const all = required ? groups : [{ options: [ANY] }, ...groups];
  const everything = all.flatMap(({ options }) => options);
  // Best matches first while typing, so without their groups.
  const shown: OptionGroup[] =
    open && typed.trim() ? [{ options: matchOptions(everything, typed) }] : all;
  const options = shown.flatMap((group) => group.options);
  const current = everything.find((it) => it.value === chosen) ?? everything[0];
  // What's highlighted counts, so that "Search" also works with the list open.
  const pending = (open && options[active]) || current;

  function show(text = "") {
    setOpen(true);
    setTyped(text);
    setActive(text.trim() ? 0 : everything.indexOf(current));
  }

  function choose(option: Option) {
    setChosen(option.value);
    setOpen(false);
    setTyped("");
  }

  function onKeyDown(event: KeyboardEvent) {
    // While someone is still composing a character, the keys are for that.
    if (event.nativeEvent.isComposing) return;
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step) {
      event.preventDefault();
      if (!open) show();
      else if (options.length > 0) {
        setActive((active + step + options.length) % options.length);
      }
    } else if (open && event.key === "Enter") {
      event.preventDefault();
      choose(pending);
    } else if (open && event.key === "Escape") {
      event.preventDefault();
      choose(current);
    }
  }

  useEffect(() => {
    const list = listRef.current;
    const option = list?.querySelector<HTMLElement>("[aria-selected=true]");
    if (!open || !list || !option) return;
    // Only the list should scroll, not the page.
    const box = list.getBoundingClientRect();
    const at = option.getBoundingClientRect();
    if (at.top < box.top) list.scrollTop -= box.top - at.top;
    else if (at.bottom > box.bottom) list.scrollTop += at.bottom - box.bottom;
  }, [open, active, typed]);

  // Typing again right after choosing should replace the old one.
  useEffect(() => {
    const input = inputRef.current;
    if (!open && document.activeElement === input) input?.select();
  }, [open]);

  // A phone's keyboard can cover the list.
  useEffect(() => {
    if (!open) return;
    const reveal = () => {
      const field = fieldRef.current?.getBoundingClientRect();
      const list = listRef.current?.getBoundingClientRect();
      if (!field || !list) return;
      const view = window.visualViewport;
      const top = view?.offsetTop ?? 0;
      const hidden = list.bottom + 8 - (top + (view?.height ?? innerHeight));
      const by = Math.min(hidden, field.top - top - 8);
      if (by > 0) window.scrollBy({ top: by });
    };
    reveal();
    window.visualViewport?.addEventListener("resize", reveal);
    return () => window.visualViewport?.removeEventListener("resize", reveal);
  }, [open]);

  return (
    <div ref={fieldRef} className={`relative text-sm text-muted ${className}`}>
      <label htmlFor={`${id}-input`}>{label}</label>
      <input type="hidden" name={name} value={pending.value} />
      <div className="relative mt-1">
        <input
          ref={inputRef}
          id={`${id}-input`}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={open ? `${id}-list` : undefined}
          aria-autocomplete="list"
          aria-activedescendant={
            open && options[active] ? `${id}-${active}` : undefined
          }
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          inputMode={inputMode}
          maxLength={50}
          value={open ? typed : current.label}
          placeholder={current.label}
          onChange={(event) => show(event.target.value)}
          onClick={() => !open && show()}
          onKeyDown={onKeyDown}
          onBlur={() => open && choose(pending)}
          className="block w-full text-ellipsis rounded-md border border-line bg-panel py-2 pr-8 pl-3 text-base text-fg placeholder:text-muted"
        />
        <svg
          aria-hidden
          viewBox="0 0 12 12"
          className="pointer-events-none absolute top-1/2 right-3 size-3 -translate-y-1/2 fill-none stroke-fg stroke-2"
        >
          <path d="M2 4l4 4 4-4" />
        </svg>
      </div>
      {open && (
        <div className="absolute top-full left-0 z-20 mt-1.5 w-full overflow-hidden rounded-md bg-panel text-base text-fg shadow-[0_4px_0_var(--color-line),0_14px_34px_rgb(15_47_71/0.28)]">
          <div
            ref={listRef}
            id={`${id}-list`}
            role="listbox"
            aria-label={label}
            // Keeps the field focused.
            onMouseDown={(event) => event.preventDefault()}
            className="max-h-64 overflow-y-auto overscroll-contain p-1"
          >
            {shown.map((group, g) => {
              const before = shown
                .slice(0, g)
                .reduce((sum, it) => sum + it.options.length, 0);
              const items = group.options.map((option, i) => (
                <div
                  key={option.value}
                  id={`${id}-${before + i}`}
                  role="option"
                  aria-selected={before + i === active}
                  onClick={() => {
                    choose(option);
                    // Puts a phone's keyboard away.
                    if (matchMedia("(pointer: coarse)").matches) {
                      inputRef.current?.blur();
                    }
                  }}
                  className="cursor-pointer rounded px-2 py-1.5 wrap-anywhere hover:bg-line aria-selected:bg-accent aria-selected:text-ink"
                >
                  {option.label}
                </div>
              ));
              return group.name ? (
                <div
                  key={group.name}
                  role="group"
                  aria-labelledby={`${id}-group-${g}`}
                >
                  <div
                    id={`${id}-group-${g}`}
                    role="presentation"
                    className="px-2 pt-3 pb-1 text-sm font-semibold text-muted"
                  >
                    {group.name}
                  </div>
                  {items}
                </div>
              ) : (
                items
              );
            })}
          </div>
          {options.length === 0 && (
            <p className="px-3 pb-3 text-sm">Nothing matches that.</p>
          )}
        </div>
      )}
      <span role="status" className="sr-only">
        {open &&
          typed.trim() &&
          `${options.length} ${options.length === 1 ? "match" : "matches"}`}
      </span>
    </div>
  );
}

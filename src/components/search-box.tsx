"use client";

import Form from "next/form";
import {
  useRef,
  useState,
  type FocusEvent,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { MAX_QUERY } from "@/lib/search";

/** For the links in the panel. */
export const ROW =
  "group flex min-h-11 items-center gap-3 overflow-hidden rounded-lg pl-2 outline-offset-0! hover:bg-page focus-visible:bg-page";
/** For what Enter does, which comes first. */
export const ENTER_ROW = `${ROW} bg-page ring-2 ring-accent ring-inset`;

export function EnterStub() {
  return (
    <span
      aria-hidden
      className="grid w-14 shrink-0 place-items-center self-stretch border-l-2 border-dashed border-ink/35 bg-accent text-sm font-semibold text-ink"
    >
      Enter
    </span>
  );
}

type Props = {
  /** The page with the results. It gets what was typed as `q`. */
  action: string;
  /** Tells this search from others on the page. */
  name?: string;
  label: string;
  placeholder: string;
  className: string;
  formClassName?: string;
  inputClassName: string;
  /** After the field, such as a button. */
  after?: ReactNode;
  /** Whether searching for nothing leads somewhere too. */
  canBeEmpty?: boolean;
  /** What a screen reader says about the panel while someone types. */
  status?: (query: string) => string;
  /** The links in the panel, which call `leave`. Null for no panel. */
  children: (query: string, leave: () => void) => ReactNode;
};

/** A search box with a panel of links below it, for the keyboard too. */
export function SearchBox({
  action,
  name,
  label,
  placeholder,
  className,
  formClassName,
  inputClassName,
  after,
  canBeEmpty = false,
  status,
  children,
}: Props) {
  // A copy of what the box says. The box keeps its own text, as people can
  // type before this code has loaded.
  const [query, setQuery] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const panel = isOpen ? children(query, leave) : null;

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
    if (!canBeEmpty && !input.current?.value.trim()) event.preventDefault();
    else leave();
  }

  function move(event: KeyboardEvent) {
    // Keys that pick a word in a Japanese keyboard aren't for the panel.
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape" && panel) {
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
    // A button after the field counts as the field.
    const focused = document.activeElement as HTMLInputElement;
    const at = Math.max(0, stops.indexOf(focused));
    stops[(at + step + stops.length) % stops.length]?.focus();
  }

  return (
    <div
      ref={box}
      onBlur={closeWhenLeft}
      onKeyDown={move}
      className={`relative ${className}`}
    >
      <Form
        action={action}
        role="search"
        aria-label={name}
        onSubmit={submit}
        className={formClassName}
      >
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
          aria-label={label}
          placeholder={placeholder}
          className={`text-fg text-ellipsis placeholder:text-muted ${inputClassName}`}
        />
        {after}
      </Form>
      {panel && (
        <div
          // Focus stays in the box while clicking, or the panel would be gone
          // before the click lands: Safari doesn't focus links.
          onMouseDown={(event) => event.preventDefault()}
          className="absolute top-full left-0 z-20 mt-2.5 max-h-[70vh] w-full min-w-72 overflow-y-auto rounded-xl bg-panel p-2 text-fg shadow-[0_4px_0_var(--color-line),0_14px_34px_rgb(15_47_71/0.28)]"
        >
          {panel}
        </div>
      )}
      {status && (
        <span role="status" className="sr-only">
          {panel && status(query)}
        </span>
      )}
    </div>
  );
}

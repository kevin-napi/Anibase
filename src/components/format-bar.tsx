"use client";

import { useState, type ReactNode, type RefObject } from "react";
import { EMOTE_NAMES, EMOTES } from "@/lib/emotes";
import {
  insertLink,
  insertText,
  toggleLines,
  toggleMark,
  type Edit,
} from "@/lib/post-editor";
import { Emote } from "./emote";

const BUTTON =
  "grid h-9 min-w-9 place-items-center rounded-md px-2 hover:bg-panel hover:text-accent-ink disabled:opacity-50 aria-pressed:bg-panel aria-pressed:text-accent-ink aria-expanded:bg-panel";

type Change = (text: string, start: number, end: number) => Edit;

const mark =
  (value: string): Change =>
  (text, start, end) =>
    toggleMark(text, start, end, value);
const lines =
  (style: Parameters<typeof toggleLines>[3]): Change =>
  (text, start, end) =>
    toggleLines(text, start, end, style);

const Icon = ({ children }: { children: ReactNode }) => (
  <svg
    viewBox="0 0 20 20"
    aria-hidden
    className="size-5 fill-none stroke-current stroke-2 [stroke-linecap:round] [stroke-linejoin:round]"
  >
    {children}
  </svg>
);

type Tool = { name: string; change: Change; key?: string; icon: ReactNode };

const TOOLS: Tool[][] = [
  [
    {
      name: "Bold",
      change: mark("**"),
      key: "b",
      icon: <b className="font-extrabold">B</b>,
    },
    {
      name: "Italic",
      change: mark("*"),
      key: "i",
      icon: <i className="font-serif text-lg leading-none">I</i>,
    },
    { name: "Underline", change: mark("__"), key: "u", icon: <u>U</u> },
    { name: "Strikethrough", change: mark("~~"), icon: <s>S</s> },
  ],
  [
    {
      name: "Heading",
      change: lines("heading"),
      icon: <span className="font-display font-extrabold">H</span>,
    },
    {
      name: "Bullet list",
      change: lines("bullets"),
      icon: (
        <Icon>
          <path d="M3.5 5h.01M3.5 10h.01M3.5 15h.01M8 5h9M8 10h9M8 15h9" />
        </Icon>
      ),
    },
    {
      name: "Numbered list",
      change: lines("numbers"),
      icon: (
        <Icon>
          <path d="M9 5h8M9 10h8M9 15h8" />
          <path
            d="M2.5 4 4 3v5M2.5 12.500q3-1.5 2.5.5l-2.5 4H5"
            strokeWidth="1.5"
          />
        </Icon>
      ),
    },
    {
      name: "Quote",
      change: lines("quote"),
      icon: (
        <Icon>
          <path d="M8 5Q4 6.5 4 11v3.500h4V11H4M16.5 5q-4 1.5-4 6v3.500h4V11h-4" />
        </Icon>
      ),
    },
  ],
  [
    {
      name: "Link",
      change: insertLink,
      key: "k",
      icon: (
        <Icon>
          <path d="m8.5 11.5 3-3M9 6l2-2a3.5 3.5 0 0 1 5 5l-2 2M11 14l-2 2a3.5 3.5 0 0 1-5-5l2-2" />
        </Icon>
      ),
    },
    {
      name: "Spoiler",
      change: mark("||"),
      icon: (
        <Icon>
          <path d="M3 3l14 14M8 5q6-1.5 9.5 5-1 1.8-2.3 3M12 15q-6 1.5-9.5-5 1-1.8 2.3-3" />
        </Icon>
      ),
    },
  ],
];

const SHORTCUTS = new Map(
  TOOLS.flat().flatMap(({ key, change }) => (key ? [[key, change]] : [])) as [
    string,
    Change,
  ][],
);

/** Changes the text as if it was typed, so undo works. */
export function applyEdit(
  area: HTMLTextAreaElement,
  change: Change,
  setBody: (body: string) => void,
) {
  const { value, selectionStart, selectionEnd, maxLength } = area;
  const edit = change(value, selectionStart, selectionEnd);
  const next = value.slice(0, edit.from) + edit.insert + value.slice(edit.to);
  if (maxLength > 0 && next.length > maxLength) return;
  area.focus();
  area.setSelectionRange(edit.from, edit.to);
  // Deprecated, but nothing else keeps the browser's undo.
  const isDone = edit.insert
    ? document.execCommand("insertText", false, edit.insert)
    : document.execCommand("delete");
  if (!isDone || area.value !== next) setBody(next);
  const select = () => area.setSelectionRange(...edit.selection);
  if (area.value === next) select();
  else requestAnimationFrame(select);
}

/** What Ctrl or Cmd with this letter does, if anything. */
export const shortcutFor = (event: {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
}): Change | undefined =>
  (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey
    ? SHORTCUTS.get(event.key.toLowerCase())
    : undefined;

type Props = {
  areaRef: RefObject<HTMLTextAreaElement | null>;
  setBody: (body: string) => void;
  canPreview: boolean;
  isPreview: boolean;
  setIsPreview: (isPreview: boolean) => void;
};

/** The buttons above a post that's being written. */
export function FormatBar({
  areaRef,
  setBody,
  canPreview,
  isPreview,
  setIsPreview,
}: Props) {
  const [isPicking, setIsPicking] = useState(false);

  const run = (change: Change) =>
    areaRef.current && applyEdit(areaRef.current, change, setBody);

  return (
    <div className="rounded-t-md border border-b-0 border-line bg-page/60 p-1">
      <div
        role="toolbar"
        aria-label="Formatting"
        className="flex flex-wrap items-center gap-y-1"
      >
        {TOOLS.map((group, index) => (
          <div
            key={index}
            className="flex items-center border-r border-line px-1 first:pl-0"
          >
            {group.map(({ name, change, key, icon }) => (
              <button
                key={name}
                type="button"
                aria-label={name}
                title={key ? `${name} (Ctrl+${key.toUpperCase()})` : name}
                disabled={isPreview}
                onClick={() => run(change)}
                className={BUTTON}
              >
                {icon}
              </button>
            ))}
          </div>
        ))}
        <button
          type="button"
          aria-expanded={isPicking && !isPreview}
          disabled={isPreview}
          onClick={() => setIsPicking(!isPicking)}
          className={`${BUTTON} ml-1 grid-flow-col gap-1.5 text-sm font-semibold`}
        >
          <Emote name="smile" className="size-5" />
          Emotes
        </button>
        <button
          type="button"
          aria-pressed={isPreview}
          disabled={!canPreview}
          onClick={() => setIsPreview(!isPreview)}
          className={`${BUTTON} ml-auto text-sm font-semibold`}
        >
          {isPreview ? "Keep writing" : "Preview"}
        </button>
      </div>
      {isPicking && !isPreview && (
        <ul
          aria-label="Emotes"
          className="mt-1 flex flex-wrap border-t border-line pt-1"
        >
          {EMOTE_NAMES.map((name) => (
            <li key={name}>
              <button
                type="button"
                aria-label={EMOTES[name]}
                title={`:${name}:`}
                onClick={() =>
                  run((_, start, end) => insertText(start, end, `:${name}:`))
                }
                className="grid size-11 place-items-center rounded-md hover:bg-panel"
              >
                <Emote name={name} className="size-7" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

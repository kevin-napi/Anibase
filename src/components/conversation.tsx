"use client";

import {
  useEffect,
  useEffectEvent,
  useId,
  useRef,
  useState,
  useTransition,
  type FormEvent,
  type ReactNode,
} from "react";
import { draftKey, readDraft, saveDraft } from "@/lib/drafts";
import { timeAgo } from "@/lib/forum";
import { sendMessage, sendMessageReport } from "@/lib/message-actions";
import {
  addLatest,
  addOlder,
  conversationHref,
  MAX_MESSAGE,
  messageLength,
  type Message,
  type MessagePage,
} from "@/lib/messages";
import { updateBell } from "./bell";
import { ReportButton } from "./report-button";

/** How often to look for new messages while the page is in view. */
const EVERY = 30_000;
const OFFLINE = "We couldn't reach Anistub. Check your connection.";

type Props = {
  viewerId: string;
  otherId: string;
  name: string;
  saved: MessagePage;
  loadedAt: Date;
  /** Shown instead of the text field when they can't write. */
  closed: ReactNode;
};

/**
 * The messages between two people. It never refreshes the page, and it only
 * takes text out of the field once that was sent.
 */
export function Conversation({
  viewerId,
  otherId,
  name,
  saved,
  loadedAt,
  closed,
}: Props) {
  const [page, setPage] = useState(saved);
  const [now, setNow] = useState(loadedAt);
  const [news, setNews] = useState("");
  const [olderError, setOlderError] = useState("");
  const [isLoadingOlder, startLoadingOlder] = useTransition();
  const box = useRef<HTMLDivElement>(null);
  const newestId = useRef(saved.messages.at(-1)?.id ?? 0);
  const readId = useRef(0);
  const [isSignedOut, setIsSignedOut] = useState(false);

  async function call(options: Record<string, number>, init?: RequestInit) {
    const query = new URLSearchParams({ viewer: viewerId });
    for (const [key, value] of Object.entries(options)) {
      query.set(key, String(value));
    }
    const response = await fetch(`/api/messages/${otherId}?${query}`, init);
    if (response.status === 401) {
      // Whoever is here now may not be the one these are for.
      setIsSignedOut(true);
      setPage({ messages: [], hasOlder: false });
      throw new Error("Signed out");
    }
    return response;
  }

  async function fetchPage(
    options: Record<string, number> = {},
  ): Promise<MessagePage> {
    const response = await call(options);
    if (!response.ok) throw new Error(`Got ${response.status}`);
    const { messages, hasOlder }: MessagePage = await response.json();
    return {
      messages: messages.map((item) => ({ ...item, at: new Date(item.at) })),
      hasOlder,
    };
  }

  async function markRead(upTo: number) {
    if (upTo <= readId.current) return;
    const response = await call({ upTo }, { method: "POST" });
    if (!response.ok) return;
    readId.current = upTo;
    updateBell();
  }

  async function load() {
    // Nobody is reading in a tab that's out of sight.
    if (isSignedOut || document.visibilityState !== "visible") return;
    try {
      const latest = await fetchPage();
      const last = latest.messages.at(-1)?.id ?? 0;
      const newest = latest.messages.findLast(({ isOwn }) => !isOwn)?.id ?? 0;
      if (newest > newestId.current) setNews(`New message from ${name}`);
      newestId.current = Math.max(newestId.current, last);
      setPage((shown) => addLatest(shown, latest));
      setNow(new Date());
      // Their own messages don't need marking.
      if (newest > readId.current) await markRead(last);
    } catch {
      // Signed out, or offline and the next try may work.
    }
  }

  const look = useEffectEvent(load);
  useEffect(() => {
    const listener = () => void look();
    listener();
    const timer = setInterval(listener, EVERY);
    document.addEventListener("visibilitychange", listener);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", listener);
    };
  }, []);

  function loadOlder() {
    startLoadingOlder(async () => {
      try {
        const older = await fetchPage({ before: page.messages[0].id });
        setPage((shown) => addOlder(shown, older));
        setOlderError("");
        // The button may be gone now, and focus with it.
        if (!older.hasOlder) box.current?.focus();
      } catch {
        setOlderError(OFFLINE);
      }
    });
  }

  function onSent(sent: Message) {
    setPage((shown) => addLatest(shown, { messages: [sent], hasOlder: false }));
    setNow(new Date());
    // The box is upside down, so this is its end.
    box.current?.scrollTo({ top: 0 });
    // They may have written something in the meantime.
    void load();
  }

  if (isSignedOut) {
    return (
      <p role="alert" className="mt-6 rounded-lg bg-panel p-5">
        You&apos;ve been signed out.{" "}
        {/* A whole new page, as this one is for someone who's gone. */}
        <a
          href={conversationHref(otherId)}
          className="underline hover:text-accent-ink"
        >
          Load the page again
        </a>
      </p>
    );
  }
  return (
    <div className="mt-6 rounded-lg bg-panel shadow-[0_3px_0_var(--color-line)]">
      {page.messages.length === 0 ? (
        <p className="p-5 text-muted">
          No messages yet.{!closed && ` Say hi to ${name}!`}
        </p>
      ) : (
        // Upside down with one upright list in it, so that it starts at the
        // newest message and stays there, even before any script runs.
        <div
          ref={box}
          tabIndex={0}
          role="region"
          aria-label={`Messages with ${name}`}
          className="flex max-h-[60svh] flex-col-reverse overflow-y-auto overscroll-contain rounded-t-lg p-4 focus-visible:-outline-offset-2! sm:p-5"
        >
          <div>
            {page.hasOlder && (
              <div className="mb-5 text-center">
                <button
                  type="button"
                  disabled={isLoadingOlder}
                  onClick={loadOlder}
                  className="cursor-pointer underline hover:text-accent-ink disabled:opacity-60"
                >
                  Show earlier messages
                </button>
                <p role="alert" className="mt-2 text-sm empty:sr-only">
                  {olderError}
                </p>
              </div>
            )}
            <ul className="space-y-4">
              {page.messages.map((message) => (
                <Line
                  key={message.id}
                  message={message}
                  name={name}
                  now={now}
                />
              ))}
            </ul>
          </div>
        </div>
      )}
      <p role="status" className="sr-only">
        {news}
      </p>
      <div className="border-t border-line p-4 sm:p-5">
        {closed || (
          <Composer
            viewerId={viewerId}
            otherId={otherId}
            name={name}
            onSent={onSent}
          />
        )}
      </div>
    </div>
  );
}

function Line({
  message: { id, isOwn, body, at },
  name,
  now,
}: {
  message: Message;
  name: string;
  now: Date;
}) {
  return (
    <li className={`flex flex-col ${isOwn ? "items-end" : "items-start"}`}>
      <p
        className={`max-w-[85%] rounded-lg px-3.5 py-2 whitespace-pre-line wrap-anywhere ${isOwn ? "rounded-br-none" : "rounded-bl-none"} ${
          body === null
            ? "border border-line text-muted"
            : isOwn
              ? "bg-accent text-ink"
              : "bg-page"
        }`}
      >
        <span className="sr-only">{isOwn ? "You" : name}: </span>
        {body ?? "A moderator removed this message."}
      </p>
      <div className="mt-1 flex flex-wrap items-start gap-x-3 text-sm">
        <time dateTime={at.toISOString()} className="text-muted">
          {timeAgo(at, now)}
        </time>
        {!isOwn && body !== null && (
          <ReportButton
            what="message"
            send={sendMessageReport.bind(null, id)}
            signInHref={null}
            className=""
          />
        )}
      </div>
    </li>
  );
}

/** When to start counting down the room that's left. */
const NEARLY_FULL = MAX_MESSAGE - 200;

function Composer({
  viewerId,
  otherId,
  name,
  onSent,
}: {
  viewerId: string;
  otherId: string;
  name: string;
  onSent: (sent: Message) => void;
}) {
  const key = draftKey(viewerId, otherId);
  const lastTry = useRef({ text: "", sendKey: "" });
  // The browser owns the text, so nothing React does can undo typing.
  const area = useRef<HTMLTextAreaElement>(null);
  const id = useId();
  const [length, setLength] = useState(0);
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  const update = (text: string) => {
    saveDraft(key, text);
    setLength(messageLength(text));
  };

  useEffect(() => {
    const field = area.current!;
    // Unless they were faster than the page.
    if (!field.value) field.value = readDraft(key);
  }, [key]);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (isPending) return;
    const field = area.current!;
    const text = field.value;
    // It may have been sent when the answer got lost on the way back.
    if (lastTry.current.text !== text) {
      lastTry.current = { text, sendKey: crypto.randomUUID() };
    }
    const { sendKey } = lastTry.current;
    startTransition(async () => {
      const result = await sendMessage(viewerId, otherId, text, sendKey).catch(
        () => ({ error: OFFLINE }),
      );
      if ("error" in result) {
        setError(result.error);
        return;
      }
      setError("");
      lastTry.current = { text: "", sendKey: "" };
      // Whatever they added while it was being sent stays.
      if (field.value.startsWith(text)) {
        field.value = field.value.slice(text.length);
      }
      update(field.value);
      onSent(result.sent);
    });
  }

  return (
    <form onSubmit={submit}>
      <label htmlFor={id} className="block font-semibold">
        Your message
      </label>
      <textarea
        ref={area}
        id={id}
        rows={3}
        placeholder={`Write to ${name}`}
        onChange={(event) => update(event.target.value)}
        aria-describedby={`${id}-room`}
        className="mt-2 block w-full rounded-md border border-line bg-page px-3 py-2"
      />
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <button
          aria-disabled={isPending}
          className="cursor-pointer rounded-md bg-accent px-5 py-2.5 font-semibold text-ink hover:bg-fg hover:text-page aria-disabled:opacity-60"
        >
          Send
        </button>
        <p id={`${id}-room`} className="text-sm text-muted">
          {length > MAX_MESSAGE
            ? `${length - MAX_MESSAGE} characters too long`
            : length >= NEARLY_FULL &&
              `${MAX_MESSAGE - length} characters left`}
        </p>
      </div>
      <p role="alert" className="mt-3 empty:sr-only">
        {error}
      </p>
    </form>
  );
}

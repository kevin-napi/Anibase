"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useState,
  useTransition,
  type ChangeEvent,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  BATCH_SIZE,
  countStatuses,
  parseMalExport,
  type ImportResult,
  type MalEntry,
} from "@/lib/import";
import {
  findAniListUser,
  importFromAniList,
  importMalBatch,
  type Found,
} from "@/lib/import-actions";
import { humanize } from "@/lib/format";
import { STATUS_LABELS } from "@/lib/list";
import { MEDIA_KINDS, type MediaKind } from "@/lib/types";
import { StubLines, TEAR_STUB, TICKET, TicketBody } from "./ticket";
import { useOnLeave } from "./use-on-leave";

const PRIMARY =
  "rounded-md bg-accent px-4 py-2 font-semibold text-ink hover:bg-fg hover:text-page disabled:opacity-60";
const SECONDARY =
  "rounded-md border border-line px-4 py-2 font-semibold hover:border-accent hover:text-accent-ink";
const PANEL =
  "rounded-lg bg-panel p-6 shadow-[0_3px_0_var(--color-line)] flex flex-col";

const OFFLINE = { error: "We couldn't reach Anistub. Check your connection." };
/**
 * Between batches. The whole site shares AniList's 30 requests a minute, so an
 * import leaves half of them for everyone else.
 */
const PAUSE = 4000;
const MAX_TRIES = 5;

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

type Ready = Found & { from: string; entries: MalEntry[] | null };

/** Unpacks the .gz MyAnimeList serves, unless the browser already did. */
async function readFile(file: File): Promise<string> {
  const start = new Uint8Array(await file.slice(0, 2).arrayBuffer());
  const isPacked = start[0] === 0x1f && start[1] === 0x8b;
  return isPacked
    ? new Response(
        file.stream().pipeThrough(new DecompressionStream("gzip")),
      ).text()
    : file.text();
}

export function ImportList({
  kind: initialKind,
  hasList,
}: {
  kind: MediaKind;
  hasList: Record<MediaKind, boolean>;
}) {
  const router = useRouter();
  const [ready, setReady] = useState<Ready | null>(null);
  const [replace, setReplace] = useState(false);
  const [done, setDone] = useState(0);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [message, setMessage] = useState("");
  const [isPending, startTransition] = useTransition();
  // The result stays: people may click away before it's there.
  useOnLeave(() => setMessage(""));
  const total = ready?.counts.reduce((sum, { count }) => sum + count, 0) ?? 0;

  function findUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const kind = form.get("kind") === "manga" ? "manga" : "anime";
    setMessage("");
    startTransition(async () => {
      const found = await findAniListUser(kind, String(form.get("name"))).catch(
        () => OFFLINE,
      );
      if ("error" in found) setMessage(found.error);
      else setReady({ ...found, from: "AniList", entries: null });
    });
  }

  function pickFile(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    setMessage("");
    startTransition(async () => {
      const list = parseMalExport(await readFile(file).catch(() => ""));
      input.value = ""; // So the same file can be picked again.
      if (!list) {
        setMessage(
          "That isn't a list from MyAnimeList. Export your anime or manga list there, then pick the file it gives you.",
        );
        return;
      }
      setReady({
        kind: list.kind,
        name: file.name,
        counts: countStatuses(list.entries),
        from: "MyAnimeList",
        entries: list.entries,
      });
    });
  }

  async function importFile(kind: MediaKind, entries: MalEntry[]) {
    const sum: ImportResult = {
      added: 0,
      updated: 0,
      kept: 0,
      dated: 0,
      missing: [],
    };
    let tries = 0;
    for (let i = 0; i < entries.length; ) {
      const batch = entries.slice(i, i + BATCH_SIZE);
      const saved = await importMalBatch(kind, batch, replace).catch(
        () => OFFLINE,
      );
      if ("error" in saved) return saved;
      if ("retryIn" in saved) {
        if (++tries === MAX_TRIES) {
          return {
            error:
              "AniList is too busy right now. Anything already imported is safe; try again later.",
          };
        }
        setMessage("AniList is busy. Carrying on in a moment.");
        await wait(Math.min(saved.retryIn, 60) * 1000);
        continue;
      }
      tries = 0;
      setMessage("");
      sum.added += saved.added;
      sum.updated += saved.updated;
      sum.kept += saved.kept;
      sum.dated += saved.dated;
      sum.missing.push(...saved.missing);
      i += batch.length;
      setDone(i);
      if (i < entries.length) await wait(PAUSE);
    }
    return sum;
  }

  function run({ kind, name, entries }: Ready) {
    setDone(0);
    setMessage("");
    startTransition(async () => {
      const finished = entries
        ? await importFile(kind, entries)
        : await importFromAniList(kind, name, replace).catch(() => OFFLINE);
      if ("error" in finished) {
        setMessage(finished.error);
      } else {
        setResult(finished);
        router.refresh(); // My list may have been loaded before the import.
      }
    });
  }

  function startOver() {
    setReady(null);
    setResult(null);
    setMessage("");
  }

  let content: ReactNode;
  if (result) {
    content = (
      <Finished
        kind={ready?.kind ?? "anime"}
        result={result}
        onAgain={startOver}
      />
    );
  } else if (ready) {
    content = (
      <>
        <div className={`${TICKET} sm:min-h-44`}>
          <TicketBody>
            <div className="min-w-0 flex-1 p-6">
              <p className="text-sm text-muted">
                {humanize(ready.kind)} list from {ready.from}
              </p>
              <h2 className="truncate font-display text-2xl font-extrabold">
                {ready.name}
              </h2>
              <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-2">
                {ready.counts.map(({ status, count }) => (
                  <li key={status}>
                    <span className="font-semibold">{count}</span>{" "}
                    <span className="text-muted">
                      {STATUS_LABELS[ready.kind][status]}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </TicketBody>
          <button
            aria-label={`Import ${total} ${ready.kind}`}
            disabled={isPending}
            onClick={() => run(ready)}
            className={`${TEAR_STUB} sm:w-44`}
          >
            <StubLines
              stub={{
                top: "Admit",
                main: String(total),
                bottom: isPending ? "Importing" : "Tear off to import",
              }}
            />
          </button>
        </div>

        {isPending ? (
          <Progress done={ready.entries ? done : null} total={total} />
        ) : (
          <>
            {hasList[ready.kind] && (
              <fieldset className="mt-6 grid gap-2">
                <legend className="mb-2 font-semibold">
                  If something is already on your Anistub list
                </legend>
                <Choice checked={!replace} onPick={() => setReplace(false)}>
                  Leave it as it is, and only add missing finish dates
                </Choice>
                <Choice checked={replace} onPick={() => setReplace(true)}>
                  Replace it with the imported one
                </Choice>
              </fieldset>
            )}
            <button onClick={startOver} className={`mt-6 ${SECONDARY}`}>
              Pick another list
            </button>
          </>
        )}
      </>
    );
  } else {
    content = (
      <div className="grid gap-5 md:grid-cols-2">
        <form onSubmit={findUser} className={PANEL}>
          <h2 className="font-display text-2xl font-bold">From AniList</h2>
          <p className="mt-2 text-muted">
            Your list there has to be public. There&apos;s no need to log in.
          </p>
          <label className="mt-6 text-sm text-muted">
            List
            <select
              name="kind"
              defaultValue={initialKind}
              className="mt-1 block w-full rounded-md border border-line bg-page px-3 py-2 text-base text-fg"
            >
              {MEDIA_KINDS.map((kind) => (
                <option key={kind} value={kind}>
                  {humanize(kind)}
                </option>
              ))}
            </select>
          </label>
          <label className="mt-4 text-sm text-muted">
            AniList username
            <input
              name="name"
              required
              maxLength={200}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              className="mt-1 block w-full rounded-md border border-line bg-page px-3 py-2 text-base text-fg"
            />
          </label>
          <button disabled={isPending} className={`mt-4 self-start ${PRIMARY}`}>
            {isPending ? "Looking" : "Find my list"}
          </button>
        </form>

        <div className={PANEL}>
          <h2 className="font-display text-2xl font-bold">From MyAnimeList</h2>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-muted">
            <li>
              Open{" "}
              <a
                href="https://myanimelist.net/panel.php?go=export"
                target="_blank"
                rel="noreferrer"
                className="text-fg underline hover:text-accent-ink"
              >
                MyAnimeList&apos;s export page
              </a>{" "}
              and sign in there.
            </li>
            <li>Choose Anime List or Manga List, then export it.</li>
            <li>Pick the file it gives you here. No need to unzip it.</li>
          </ol>
          <label
            className={`relative mt-6 cursor-pointer self-start focus-within:outline-2 focus-within:outline-offset-3 focus-within:outline-fg md:mt-auto ${PRIMARY}`}
          >
            Pick the file
            <input
              type="file"
              accept=".xml,.gz"
              disabled={isPending}
              onChange={pickFile}
              className="sr-only"
            />
          </label>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-8">
      {content}
      <p role="alert" className="mt-5">
        {message}
      </p>
    </div>
  );
}

function Choice({
  checked,
  onPick,
  children,
}: {
  checked: boolean;
  onPick: () => void;
  children: ReactNode;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-3">
      <input
        type="radio"
        name="existing"
        checked={checked}
        onChange={onPick}
        className="size-5 accent-accent"
      />
      {children}
    </label>
  );
}

/** With done as null, there's no telling how far along it is. */
function Progress({ done, total }: { done: number | null; total: number }) {
  return (
    <div className="mt-6">
      <progress
        aria-label="Import progress"
        value={done ?? undefined}
        max={total}
        className="block h-3 w-full appearance-none overflow-hidden rounded-full bg-line [&::-moz-progress-bar]:bg-accent [&::-webkit-progress-bar]:bg-line [&::-webkit-progress-value]:bg-accent [&::-webkit-progress-value]:transition-[width]"
      />
      <p className="mt-2 text-muted">
        {done === null
          ? "Importing your list."
          : `${done} of ${total}. Keep this page open until it's finished.`}
      </p>
    </div>
  );
}

function Finished({
  kind,
  result: { added, updated, kept, dated, missing },
  onAgain,
}: {
  kind: MediaKind;
  result: ImportResult;
  onAgain: () => void;
}) {
  const lines = [
    updated > 0 && `${updated} already on your list replaced.`,
    kept > 0 && `${kept} already on your list left as they were.`,
    dated > 0 && `${dated} of those got a finish date that was missing.`,
  ].filter(Boolean);
  return (
    <div role="status">
      <h2 className="font-display text-3xl font-extrabold">
        {added} {kind} added to your list
      </h2>
      {lines.map((line) => (
        <p key={String(line)} className="mt-2">
          {line}
        </p>
      ))}
      <div className="mt-6 flex flex-wrap gap-3">
        <Link
          href={`/list?status=all${kind === "manga" ? "&kind=manga" : ""}`}
          className={PRIMARY}
        >
          See my list
        </Link>
        <button onClick={onAgain} className={SECONDARY}>
          Import another
        </button>
      </div>
      {missing.length > 0 && (
        <details className="mt-8">
          <summary className="cursor-pointer font-semibold">
            {missing.length} couldn&apos;t be imported
          </summary>
          <p className="mt-2 text-muted">
            Anistub doesn&apos;t have these. Most often that&apos;s because
            they&apos;re adult titles.
          </p>
          <ul className="mt-3 list-disc space-y-1 pl-5">
            {missing.map((title, index) => (
              <li key={index}>{title}</li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

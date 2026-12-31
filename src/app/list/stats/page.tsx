import type { Metadata } from "next";
import Image from "next/image";
import { redirect } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { KindTabs } from "@/components/list-tabs";
import Link from "@/components/quiet-link";
import { EmptyStation } from "@/components/shasho";
import { Bars, Panel, SmallTicket } from "@/components/stat-panels";
import { getCurrentUser } from "@/lib/auth";
import { browseHref } from "@/lib/browse";
import { displayTitle, outOfTen } from "@/lib/format";
import { UNITS } from "@/lib/list";
import { parseListView } from "@/lib/list-view";
import { amount } from "@/lib/recap";
import {
  ENOUGH_SCORES,
  longTime,
  shortTime,
  standout,
  type Opinion,
  type Stats,
  type StatsMedia,
  type Studio,
} from "@/lib/stats";
import { loadStats } from "@/lib/stats-data";
import type { MediaKind } from "@/lib/types";

export const metadata: Metadata = { title: "Your stats" };

type Props = PageProps<"/list/stats">;

export default function StatsPage({ searchParams }: Props) {
  return (
    <div className="mx-auto max-w-6xl px-4 pt-10 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <h1 className="font-display text-4xl font-extrabold sm:text-5xl">
          Your stats
        </h1>
        <Suspense fallback={<div className="h-10.5 w-44" />}>
          <Tabs searchParams={searchParams} />
        </Suspense>
      </div>
      <Suspense fallback={<Skeleton />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function toView(searchParams: Props["searchParams"]) {
  return parseListView({ kind: (await searchParams).kind });
}

async function Tabs({ searchParams }: Pick<Props, "searchParams">) {
  return <KindTabs view={await toView(searchParams)} base="/list/stats" />;
}

async function Content({ searchParams }: Pick<Props, "searchParams">) {
  const { kind } = await toView(searchParams);
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in?next=/list/stats");
  return (
    // Keyed so that switching shows it's loading too.
    <Suspense key={kind} fallback={<Skeleton />}>
      <Loaded kind={kind} userId={user.id} />
    </Suspense>
  );
}

async function Loaded({ kind, userId }: { kind: MediaKind; userId: string }) {
  const { isEmpty, stats } = await loadStats(userId, kind);
  if (isEmpty) return <Empty kind={kind} />;
  if (stats) return <Numbers kind={kind} stats={stats} />;
  return (
    <p role="alert" className="mt-8">
      Your stats aren&apos;t loading right now, as AniList is busy. Your list is
      safe; try again in a minute. A very long list can take a few tries.
    </p>
  );
}

const NUMBERS_GRID = "mt-7 grid grid-cols-2 gap-4 lg:grid-cols-4";
const PANELS_GRID = "mt-5 grid gap-5 md:grid-cols-2 lg:grid-cols-3";

function Skeleton() {
  return (
    <div role="status" className="animate-pulse">
      <span className="sr-only">Loading your stats</span>
      <div className={NUMBERS_GRID}>
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="h-24 rounded-lg bg-panel sm:h-28" />
        ))}
      </div>
      <div className="mt-5 h-72 rounded-lg bg-panel sm:h-60 lg:h-44" />
      <div className={PANELS_GRID}>
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="h-80 rounded-lg bg-panel" />
        ))}
      </div>
    </div>
  );
}

function Empty({ kind }: { kind: MediaKind }) {
  return (
    <div className="mt-8">
      <EmptyStation mood="asleep">
        <h2 className="mt-6 font-display text-2xl font-extrabold">
          Nothing to count yet
        </h2>
        <p className="mx-auto mt-2 max-w-prose text-balance text-muted">
          Start {kind === "anime" ? "an anime" : "a manga"} on your list, and
          its numbers show up here.
        </p>
        <p className="mt-4">
          <Link
            href={browseHref(kind)}
            className="underline hover:text-accent-ink"
          >
            Find something to {kind === "anime" ? "watch" : "read"}
          </Link>
        </p>
      </EmptyStation>
    </div>
  );
}

function Numbers({ kind, stats }: { kind: MediaKind; stats: Stats }) {
  const isAnime = kind === "anime";
  const time = longTime(stats.minutes);
  const { mostGenres, bestGenres, longest } = stats;
  const mostCount = standout(mostGenres.map(({ count }) => count));
  const bestAverage = standout(
    bestGenres.map(({ average }) => average.toFixed(1)),
  );
  const longestRide = standout(longest.map((ride) => ride.amount));
  const measure = isAnime
    ? shortTime
    : (chapters: number) => `${amount(chapters)} ch.`;
  const { unit, done } = UNITS[kind];
  return (
    <>
      <dl className={NUMBERS_GRID}>
        {isAnime ? (
          <BigNumber
            label={`${time.unit} watched`}
            value={amount(time.value)}
          />
        ) : (
          <BigNumber label="manga started" value={amount(stats.started)} />
        )}
        <BigNumber
          label={stats.progress === 1 ? unit : `${unit}s`}
          value={amount(stats.progress)}
        />
        <BigNumber label={`${kind} finished`} value={amount(stats.finished)} />
        <BigNumber
          label="average score"
          value={stats.average === null ? "-" : stats.average.toFixed(1)}
        />
      </dl>
      {stats.unmeasured > 0 && (
        <p className="mt-3 text-sm text-muted">
          The {isAnime ? "time is" : "chapters are"} without{" "}
          {amount(stats.unmeasured)} {kind}, as we don&apos;t know{" "}
          {isAnime && "how long or "}how much you {done}.
        </p>
      )}

      {stats.years.length > 0 && (
        <div className="mt-5">
          <Panel title="Your line through the years">
            <p className="mt-1 text-sm text-muted">
              How many {kind} you {done} from each year.
            </p>
            <Line years={stats.years} />
          </Panel>
        </div>
      )}

      <div className={PANELS_GRID}>
        <Panel title="How you score">
          {stats.average === null ? (
            <Missing>Score something, and it shows up here.</Missing>
          ) : (
            <Scores scores={stats.scores} />
          )}
        </Panel>
        <Panel title={`What you ${isAnime ? "watch" : "read"} most`}>
          {mostGenres.length === 0 ? (
            <Missing>
              {stats.started === 0
                ? "Nothing started yet."
                : "We don't know the genres of these yet."}
            </Missing>
          ) : (
            <>
              <p className="mt-1 text-sm text-muted">
                How many {kind} of each genre.
              </p>
              <Bars
                max={mostGenres[0].count}
                bars={mostGenres.map(({ name, count }) => ({
                  name,
                  size: count,
                  value: amount(count),
                  isBest: count === mostCount,
                }))}
              />
            </>
          )}
        </Panel>
        <Panel title="What you like most">
          {bestGenres.length === 0 ? (
            <Missing>
              Score {ENOUGH_SCORES} {kind} of one genre, and its average shows
              up here.
            </Missing>
          ) : (
            <>
              <p className="mt-1 text-sm text-muted">
                Your average, with at least {ENOUGH_SCORES} scores.
              </p>
              <Bars
                max={10}
                bars={bestGenres.map(({ name, average }) => ({
                  name,
                  size: average,
                  value: average.toFixed(1),
                  isBest: average.toFixed(1) === bestAverage,
                }))}
              />
            </>
          )}
        </Panel>
        <Panel title={isAnime ? "Longest rides" : "Longest reads"}>
          {longest.length === 0 ? (
            <Missing>
              {stats.started === 0
                ? "Nothing started yet."
                : "Nothing to compare yet."}
            </Missing>
          ) : (
            <ol className="mt-4 space-y-3">
              {longest.map(({ media, amount: size }) => (
                <Item key={media.id} kind={kind} media={media}>
                  <span className="mt-1 flex items-center gap-3">
                    <span className="h-2 flex-1">
                      <span
                        className={`block h-full rounded-sm ${size === longestRide ? "bg-sun" : "bg-accent"}`}
                        style={{
                          width: `${(size / longest[0].amount) * 100}%`,
                        }}
                      />
                    </span>
                    <span className="font-bold">{measure(size)}</span>
                  </span>
                </Item>
              ))}
            </ol>
          )}
        </Panel>
        <Panel title="You liked more than everyone">
          <Opinions kind={kind} opinions={stats.above} />
        </Panel>
        <Panel title="You liked less">
          <Opinions kind={kind} opinions={stats.below} />
        </Panel>
      </div>

      {(stats.mostStudio || stats.bestStudio) && (
        <div className="mt-5 grid gap-5 md:grid-cols-2">
          {stats.mostStudio && (
            <SmallTicket
              label="Studio you watch most"
              main={<StudioLink studio={stats.mostStudio} />}
              count={amount(stats.mostStudio.count)}
              unit="anime"
            />
          )}
          {stats.bestStudio && (
            <SmallTicket
              label="Studio you like most"
              main={<StudioLink studio={stats.bestStudio} />}
              count={stats.bestStudio.average.toFixed(1)}
              unit="average"
            />
          )}
        </div>
      )}
    </>
  );
}

function BigNumber({ label, value }: { label: string; value: string }) {
  return (
    <div className="ticket-tall paper-shadow flex flex-col-reverse text-center">
      <dt className="ticket-stub rounded-b-lg border-t-2 border-dashed border-ink/35 bg-accent px-2 py-1.5 font-semibold text-ink">
        {label}
      </dt>
      <dd className="ticket-body rounded-t-lg bg-panel px-2 pt-4 pb-3 font-display text-4xl leading-none font-extrabold sm:text-5xl">
        {value}
      </dd>
    </div>
  );
}

const Missing = ({ children }: { children: ReactNode }) => (
  <p className="mt-2 text-muted">{children}</p>
);

/** A train line with a stop for each year. The busier, the bigger. */
function Line({ years }: Pick<Stats, "years">) {
  const counts = years.map(({ count }) => count);
  const most = Math.max(...counts);
  const best = standout(counts);
  return (
    <ol className="mt-4 grid grid-cols-6 gap-y-3 sm:grid-cols-9 lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none">
      {years.map(({ year, isOlder, count }) => (
        <li
          key={year}
          className="relative flex flex-col items-center gap-1 text-sm before:absolute before:inset-x-0 before:top-4.5 before:h-2 before:bg-accent first:before:left-1/2 last:before:right-1/2"
        >
          <span className="sr-only">
            {isOlder ? `${year} or earlier` : year}: {count}
          </span>
          <span
            aria-hidden
            className="relative grid size-11 place-items-center"
          >
            <span
              className={`grid place-items-center rounded-full border-3 text-xs font-bold ${count === best ? "border-sun bg-sun text-ink" : "border-accent bg-panel"}`}
              style={{
                width: `${1.1 + 1.45 * Math.sqrt(count / most)}rem`,
                aspectRatio: 1,
              }}
            >
              {count > 0 && amount(count)}
            </span>
          </span>
          <span aria-hidden className="text-muted">
            {isOlder ? `≤${year}` : year}
          </span>
        </li>
      ))}
    </ol>
  );
}

function Scores({ scores }: Pick<Stats, "scores">) {
  const most = Math.max(...scores);
  const best = standout(scores);
  return (
    <ol className="mt-4 flex h-52 items-stretch gap-1 sm:gap-2">
      {scores.map((count, i) => (
        <li
          key={i}
          className="flex min-w-0 flex-1 flex-col text-center text-sm"
        >
          <span className="sr-only">
            Score {i + 1}: {count}
          </span>
          <span
            aria-hidden
            className="flex min-h-0 flex-1 flex-col justify-end font-bold"
          >
            {count > 0 && amount(count)}
            <span
              className={`block shrink-0 rounded-t-sm ${count === best ? "bg-sun" : "bg-accent"}`}
              style={{ height: `${(count / most) * 85}%` }}
            />
          </span>
          <span aria-hidden className="border-t border-line pt-1 text-muted">
            {i + 1}
          </span>
        </li>
      ))}
    </ol>
  );
}

function Opinions({
  kind,
  opinions,
}: {
  kind: MediaKind;
  opinions: Opinion[];
}) {
  if (opinions.length === 0) return <Missing>Nothing so far.</Missing>;
  return (
    <ul className="mt-4 space-y-3">
      {opinions.map(({ media, score, everyone }) => (
        <Item key={media.id} kind={kind} media={media}>
          <span className="text-sm text-muted">
            You <b className="text-base text-fg">{score}</b>, everyone{" "}
            {outOfTen(everyone)}
          </span>
        </Item>
      ))}
    </ul>
  );
}

function Item({
  kind,
  media,
  children,
}: {
  kind: MediaKind;
  media: StatsMedia;
  children: ReactNode;
}) {
  const { extraLarge, color } = media.coverImage;
  return (
    <li className="group relative flex items-center gap-3">
      <span
        className="relative h-15 w-10 shrink-0 overflow-hidden rounded-sm bg-line"
        style={{ backgroundColor: color ?? undefined }}
      >
        {extraLarge && (
          <Image
            src={extraLarge}
            alt=""
            fill
            sizes="40px"
            className="object-cover"
          />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <Link
          href={`/${kind}/${media.id}`}
          className="line-clamp-2 leading-tight font-semibold wrap-anywhere group-hover:underline after:absolute after:inset-0"
        >
          {displayTitle(media.title)}
        </Link>
        {children}
      </span>
    </li>
  );
}

const StudioLink = ({ studio: { id, name } }: { studio: Studio }) => (
  <Link
    href={`/company/${id}`}
    className="group-hover:underline after:absolute after:inset-0"
  >
    {name}
  </Link>
);

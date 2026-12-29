import type { Metadata } from "next";
import Form from "next/form";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { EmptyStation } from "@/components/shasho";
import { SavePicture } from "@/components/save-picture";
import { SubmitSelect } from "@/components/submit-select";
import { TICKET, TicketBody, TicketStub } from "@/components/ticket";
import { getCurrentUser } from "@/lib/auth";
import { displayTitle } from "@/lib/format";
import {
  amount,
  counted,
  inDays,
  MONTHS,
  timeSpent,
  type Recap,
} from "@/lib/recap";
import { loadRecap } from "@/lib/recap-data";

export const metadata: Metadata = { title: "Year recap" };

type Props = PageProps<"/list/recap">;

const BUTTON =
  "inline-block rounded-md bg-accent px-4 py-2 font-semibold text-ink hover:bg-fg hover:text-page";

export default function RecapPage({ searchParams }: Props) {
  return (
    <div className="mx-auto max-w-5xl px-4 pt-10 sm:px-6">
      <Suspense>
        <Year searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Year({ searchParams }: Pick<Props, "searchParams">) {
  const { year: asked } = await searchParams;
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in?next=/list/recap");
  const { year, choices, undated, streak, recap } = await loadRecap(
    user.id,
    asked,
  );
  const dates = `/list/recap/dates?year=${year}`;

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div>
          <h1 className="font-display text-5xl font-extrabold">Your {year}</h1>
          {recap && recap.finished > 0 && (
            <p className="mt-1.5 text-lg text-muted">
              {amount(recap.finished)} anime,{" "}
              {counted(recap.episodes, "episode")} and one long trip.
            </p>
          )}
        </div>
        {/* Keyed so the field follows when a link changes the year. */}
        <Form key={year} action="/list/recap">
          <SubmitSelect
            name="year"
            aria-label="Year"
            defaultValue={year}
            className="rounded-md border border-line bg-panel px-3 py-2.5"
          >
            {choices.map((choice) => (
              <option key={choice}>{choice}</option>
            ))}
          </SubmitSelect>
        </Form>
      </div>

      {recap === null ? (
        <p role="alert" className="mt-8">
          Your recap isn&apos;t loading right now, as AniList is busy. Your list
          is safe; try again in a minute.
        </p>
      ) : recap.finished === 0 ? (
        <Empty year={year} undated={undated} dates={dates} />
      ) : (
        <>
          <Tickets recap={recap} streak={streak} />
          <div className="mt-10 flex flex-wrap items-start gap-x-6 gap-y-4">
            <SavePicture key={year} year={year} />
            <Link href={dates} className="py-2 underline hover:text-accent-ink">
              {undated > 0
                ? `Something missing? ${amount(undated)} anime ${undated === 1 ? "has" : "have"} no date yet`
                : "Change what you finished when"}
            </Link>
          </div>
        </>
      )}
    </>
  );
}

function Empty({
  year,
  undated,
  dates,
}: {
  year: number;
  undated: number;
  dates: string;
}) {
  return (
    <div className="mt-8">
      <EmptyStation mood="asleep">
        <h2 className="mt-6 font-display text-2xl font-extrabold">
          Nothing finished in {year} yet
        </h2>
        <p className="mx-auto mt-2 max-w-prose text-muted">
          {undated > 0
            ? `${amount(undated)} anime on your list ${undated === 1 ? "is" : "are"} completed, but we don't know since when. Pick the month for the ones you finished in ${year} and they join the trip.`
            : `Whatever you complete on your list gets the day you finished it, and shows up here if that's in ${year}.`}
        </p>
        {undated > 0 && (
          <p className="mt-5">
            <Link href={dates} className={BUTTON}>
              Pick the months
            </Link>
          </p>
        )}
      </EmptyStation>
    </div>
  );
}

const HEADING = "font-display text-2xl font-extrabold";

function Tickets({ recap, streak }: { recap: Recap; streak: number }) {
  const { minutes, unmeasured, favorites, genres, studio, average } = recap;
  const time = timeSpent(minutes);
  const days = inDays(minutes);
  return (
    <>
      <div className={`${TICKET} mt-7`}>
        <TicketBody>
          <div className="p-6 text-lg sm:px-8">
            <p>You spent</p>
            <p className="my-1 font-display text-5xl leading-none font-extrabold sm:text-7xl">
              {amount(time.value)} {time.unit}
            </p>
            <p>
              watching anime.
              {days && ` That's ${days} without a break.`}
            </p>
            {unmeasured > 0 && (
              <p className="mt-2 text-sm text-muted">
                Without {amount(unmeasured)} anime, as we don&apos;t know how
                long {unmeasured === 1 ? "it is" : "they are"}.
              </p>
            )}
          </div>
        </TicketBody>
        <TicketStub
          stub={{
            top: "Finished",
            main: amount(recap.finished),
            bottom: "anime",
          }}
          className="sm:w-44!"
        />
      </div>

      <section className="mt-10">
        <h2 className={HEADING}>Your favorites</h2>
        {favorites.length > 0 ? (
          <ol className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {favorites.map(({ media, score }, index) => (
              <li
                key={media.id}
                className="ticket-tall paper-shadow group relative flex flex-col"
              >
                <div
                  className="ticket-body relative aspect-[5/7] overflow-hidden rounded-t-lg bg-line"
                  style={{
                    backgroundColor: media.coverImage.color ?? undefined,
                  }}
                >
                  {media.coverImage.extraLarge && (
                    <Image
                      src={media.coverImage.extraLarge}
                      alt=""
                      fill
                      sizes="(min-width: 640px) 230px, 50vw"
                      className="object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  )}
                </div>
                <div
                  className={`ticket-stub flex-1 rounded-b-lg border-t-2 border-dashed border-ink/35 px-3 py-3 text-ink ${index === 0 ? "bg-sun" : "bg-accent"}`}
                >
                  <p className="text-sm font-semibold">You gave it {score}</p>
                  <h3 className="mt-0.5 line-clamp-3 font-display text-lg leading-tight font-bold wrap-anywhere">
                    <Link
                      href={`/anime/${media.id}`}
                      className="after:absolute after:inset-0 group-hover:underline"
                    >
                      {displayTitle(media.title)}
                    </Link>
                  </h3>
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-2 text-muted">
            Rate what you finished, and your best ones show up here.
          </p>
        )}
      </section>

      <div className="mt-10 grid gap-5 md:grid-cols-2">
        {genres.length > 0 && (
          <Panel title="Most visited genres">
            <dl className="mt-4 space-y-2.5">
              {genres.map(({ name, count }) => (
                <div
                  key={name}
                  className="grid grid-cols-[7.5rem_1fr] items-center gap-3"
                >
                  <dt>{name}</dt>
                  <dd className="flex items-center gap-2 font-bold">
                    <span className="h-4.5 flex-1">
                      <span
                        className="block h-full rounded-sm bg-accent"
                        style={{ width: `${(count / genres[0].count) * 100}%` }}
                      />
                    </span>
                    <span className="w-9">{amount(count)}</span>
                  </dd>
                </div>
              ))}
            </dl>
          </Panel>
        )}
        <Panel title="Finished each month">
          <Months recap={recap} />
        </Panel>
      </div>

      <div className="mt-5 grid gap-5 md:grid-cols-3">
        {studio && (
          <SmallTicket
            label="Studio of the year"
            main={
              <Link
                href={`/company/${studio.id}`}
                className="after:absolute after:inset-0 group-hover:underline"
              >
                {studio.name}
              </Link>
            }
            count={studio.count}
            unit="anime"
          />
        )}
        {average !== null && (
          <SmallTicket
            label="Your average score"
            main={average.toFixed(1)}
            count={recap.rated}
            unit="scored"
          />
        )}
        {streak > 0 && (
          <SmallTicket
            label="Longest box streak"
            main="Daily box"
            count={streak}
            unit={streak === 1 ? "box" : "boxes"}
          />
        )}
      </div>
    </>
  );
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="paper-shadow rounded-lg bg-panel p-6">
      <h2 className="font-display text-xl font-extrabold">{title}</h2>
      {children}
    </section>
  );
}

function Months({ recap: { months, best } }: { recap: Recap }) {
  const most = Math.max(...months);
  return (
    <ol className="mt-4 flex h-44 items-stretch gap-1 sm:gap-2">
      {months.map((count, month) => (
        <li
          key={month}
          className="flex min-w-0 flex-1 flex-col text-center text-xs sm:text-sm"
        >
          <span className="sr-only">
            {MONTHS[month]}: {count}
          </span>
          <span
            aria-hidden
            className="flex min-h-0 flex-1 flex-col justify-end font-bold"
          >
            {count > 0 && amount(count)}
            <span
              className={`block shrink-0 rounded-t-sm ${best.length < 3 && best.includes(month) ? "bg-sun" : "bg-accent"}`}
              style={{ height: `${(count / most) * 82}%` }}
            />
          </span>
          <span aria-hidden className="border-t border-line pt-1 text-muted">
            <span className="sm:hidden">{MONTHS[month][0]}</span>
            <span className="max-sm:hidden">{MONTHS[month].slice(0, 3)}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

function SmallTicket({
  label,
  main,
  count,
  unit,
}: {
  label: string;
  main: ReactNode;
  count: number;
  unit: string;
}) {
  return (
    <div className="ticket-wide group relative flex">
      <div className="ticket-body min-w-0 flex-1 rounded-l-lg bg-panel px-5 py-4">
        <p className="text-muted">{label}</p>
        <p className="mt-1 font-display text-2xl leading-tight font-extrabold wrap-anywhere">
          {main}
        </p>
      </div>
      <p className="ticket-stub flex w-22 shrink-0 flex-col items-center justify-center rounded-r-lg border-l-2 border-dashed border-ink/35 bg-accent text-sm font-semibold text-ink">
        <span className="font-display text-3xl leading-none font-extrabold">
          {amount(count)}
        </span>{" "}
        {unit}
      </p>
    </div>
  );
}

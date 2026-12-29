import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { FinishMonth } from "@/components/finish-month";
import { PageLinks } from "@/components/page-links";
import { CutImage } from "@/components/ticket";
import { findAmong, MAX_IDS } from "@/lib/anilist";
import { getCurrentUser } from "@/lib/auth";
import { lastDay } from "@/lib/finish-day";
import { displayTitle, humanize, parseId } from "@/lib/format";
import { getDatable, getFinishYears } from "@/lib/list-data";
import { orNull } from "@/lib/list-load";
import { monthsUntil, pickYear } from "@/lib/recap";

export const metadata: Metadata = { title: "When you finished what" };

type Props = PageProps<"/list/recap/dates">;

export default function DatesPage({ searchParams }: Props) {
  return (
    <div className="mx-auto max-w-4xl px-4 pt-10 sm:px-6">
      <Suspense>
        <Dates searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Dates({ searchParams }: Pick<Props, "searchParams">) {
  const params = await searchParams;
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in?next=/list/recap");
  const { years } = await getFinishYears(user.id);
  const { year } = pickYear(params.year, years);
  const dates = await getDatable(user.id, year);
  const lastPage = Math.max(1, Math.ceil(dates.size / MAX_IDS));
  const page = Math.min(parseId(String(params.page)) ?? 1, lastPage);
  const anime =
    dates.size > 0
      ? await orNull(
          // The newest shows are the likeliest to be from that year.
          findAmong([...dates.keys()], { q: "", sort: "newest", page }),
        )
      : [];

  return (
    <>
      <h1 className="font-display text-4xl font-extrabold">
        What did you finish in {year}?
      </h1>
      <p className="mt-3 max-w-prose">
        Pick a month for the ones you finished in {year}, and leave the rest.
        Each saves right away. What you complete from now on gets its date by
        itself.
      </p>
      <Link
        href={`/list/recap?year=${year}`}
        className="mt-3 inline-block underline hover:text-accent-ink"
      >
        See your {year}
      </Link>
      {anime === null && (
        <p role="alert" className="mt-8">
          Your anime aren&apos;t loading right now. Your list is safe; try again
          in a minute.
        </p>
      )}
      {anime?.length === 0 && (
        <p className="mt-8">
          {dates.size === 0
            ? "There's nothing to date: no completed anime on your list is missing one."
            : "The anime that should be here are no longer available."}
        </p>
      )}
      {anime && anime.length > 0 && (
        <ul className="mt-6 grid gap-2.5">
          {anime.map(({ id, title, coverImage, season, seasonYear }) => (
            <li key={id} className="paper-shadow">
              <div className="flex min-h-17 items-stretch overflow-hidden rounded-lg bg-panel">
                <CutImage
                  src={coverImage.extraLarge}
                  color={coverImage.color}
                  sizes="64px"
                  className="w-14"
                />
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-2 py-2.5 pr-4 pl-2">
                  <div className="min-w-0 flex-[1_1_14rem]">
                    <Link
                      href={`/anime/${id}`}
                      className="line-clamp-2 font-display leading-tight font-bold hover:text-accent-ink"
                    >
                      {displayTitle(title)}
                    </Link>
                    {seasonYear && (
                      <p className="text-sm text-muted">
                        {season
                          ? `${humanize(season)} ${seasonYear}`
                          : seasonYear}
                      </p>
                    )}
                  </div>
                  <FinishMonth
                    mediaId={id}
                    title={displayTitle(title)}
                    year={year}
                    months={monthsUntil(year, lastDay())}
                    saved={dates.get(id) ?? null}
                  />
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-8">
        <PageLinks
          page={page}
          lastPage={lastPage}
          href={(number) => `/list/recap/dates?year=${year}&page=${number}`}
        />
      </div>
    </>
  );
}

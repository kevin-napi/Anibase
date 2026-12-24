import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AnimeCard, CARD_GRID } from "@/components/anime-card";
import { LoadError } from "@/components/load-error";
import { CutImage, TICKET, TicketBody, TicketStub } from "@/components/ticket";
import { getCompany, MAX_PEOPLE_PAGE } from "@/lib/anilist";
import { parseId, scoreSummary } from "@/lib/format";
import { favouritesStub } from "@/lib/ticket";
import type { CompanyDetail } from "@/lib/types";
import { PageNumber } from "@/components/page-links";

type Props = PageProps<"/company/[id]">;

async function readPage(searchParams: Props["searchParams"]) {
  const requested = Math.trunc(Number((await searchParams).page)) || 1;
  return Math.min(Math.max(requested, 1), MAX_PEOPLE_PAGE);
}

export async function generateMetadata({
  params,
  searchParams,
}: Props): Promise<Metadata> {
  const id = parseId((await params).id);
  // The same page as below, so that it's one request for both.
  const page = await readPage(searchParams);
  const company = id && (await getCompany(id, page).catch(() => null));
  return {
    title: company ? company.name : "Company",
    description: company ? `Anime by ${company.name}.` : undefined,
    // Crawling every page would use up AniList's request limit.
    robots: { index: false, follow: false },
  };
}

export default function CompanyPage(props: Props) {
  return (
    <div className="mx-auto max-w-7xl px-4 pt-10 sm:px-6">
      <Suspense
        fallback={
          <div role="status" className="animate-pulse">
            <span className="sr-only">Loading</span>
            <div className="h-36 rounded-lg bg-panel" />
          </div>
        }
      >
        <Company {...props} />
      </Suspense>
    </div>
  );
}

async function Company({ params, searchParams }: Props) {
  const id = parseId((await params).id);
  if (!id) notFound();
  const page = await readPage(searchParams);

  let company: CompanyDetail | null;
  try {
    company = await getCompany(id, page);
  } catch (error) {
    console.error(error);
    return <LoadError />;
  }
  if (!company) notFound();

  const { name, isStudio, favourites, anime, hasNextPage } = company;
  return (
    <article>
      <div className={TICKET}>
        <TicketBody>
          {anime[0] && (
            <CutImage
              src={anime[0].coverImage.extraLarge}
              color={anime[0].coverImage.color}
              sizes="(min-width: 640px) 128px, 96px"
              preload
              className="min-h-36 w-24 sm:w-32"
            />
          )}
          <div className="min-w-0 flex-1 self-center py-5 pr-4 pl-3 sm:pr-8 sm:pl-4">
            <h1 className="font-display text-2xl leading-tight font-extrabold text-balance wrap-anywhere sm:text-4xl">
              {name}
            </h1>
            <p className="mt-2 text-muted">
              {isStudio
                ? "Animation studio"
                : "Produces, funds or distributes anime"}
            </p>
          </div>
        </TicketBody>
        <TicketStub stub={favouritesStub(favourites)} className="lg:w-40" />
      </div>

      <section className="mt-8">
        <h2 className="mb-4 font-display text-2xl font-bold">Anime</h2>
        {anime.length === 0 ? (
          <p>Nothing to show here.</p>
        ) : (
          <div className={CARD_GRID}>
            {anime.map((item) => (
              <AnimeCard
                key={item.id}
                anime={item}
                meta={[item.seasonYear, scoreSummary(item)]
                  .filter(Boolean)
                  .join(", ")}
              />
            ))}
          </div>
        )}
      </section>

      {(page > 1 || hasNextPage) && (
        <nav
          aria-label="Pages"
          className="mt-10 flex items-center justify-center gap-6"
        >
          {page > 1 && (
            <Link
              className="underline"
              href={`/company/${id}?page=${page - 1}`}
            >
              Previous
            </Link>
          )}
          <PageNumber page={page} isLast={!hasNextPage && anime.length > 0} />
          {hasNextPage && (
            <Link
              className="underline"
              href={`/company/${id}?page=${page + 1}`}
            >
              Next
            </Link>
          )}
        </nav>
      )}
    </article>
  );
}

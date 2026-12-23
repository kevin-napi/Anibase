import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound, unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { AnimeCard, CARD_GRID } from "@/components/anime-card";
import { Avatar } from "@/components/avatar";
import { CharacterCard } from "@/components/character-card";
import { BlockButton, FriendButtons } from "@/components/friend-buttons";
import { ModeratorBadge } from "@/components/moderator-badge";
import { ReportButton } from "@/components/report-button";
import { ReviewTicket } from "@/components/review-ticket";
import { SimilarityBar } from "@/components/similarity-bar";
import { TICKET, TicketBody, TicketStub } from "@/components/ticket";
import { accentStyle } from "@/lib/accent";
import { getMediaByIds } from "@/lib/anilist";
import { getCurrentUser } from "@/lib/auth";
import { getFriendship, getOverlaps } from "@/lib/friend-data";
import { displayTitle, humanize } from "@/lib/format";
import { mediaLength, STATUS_LABELS } from "@/lib/list";
import { conversationHref } from "@/lib/messages";
import { sendReport } from "@/lib/review-actions";
import { isModerator } from "@/lib/report-data";
import { getReviewsBy } from "@/lib/review-data";
import { getCollectionCounts, getCollectionPage } from "@/lib/loot-data";
import { parseHandle } from "@/lib/profile";
import {
  getListStats,
  getOwnProfile,
  getProfileByHandle,
  getRecentEntries,
  pictureUrl,
  type ListStats,
} from "@/lib/profile-data";

type Props = PageProps<"/u/[handle]">;

const BUTTON =
  "inline-block rounded-md bg-accent px-4 py-2 font-semibold text-ink hover:bg-fg hover:text-page";

const RECENT = 12;
const BEST_CARDS = 10;
const REVIEWS = 5;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const handle = parseHandle((await params).handle);
  return {
    title: handle ? `@${handle}` : "Profile",
    // People choose to share their page here, not to be found by search engines.
    robots: { index: false },
  };
}

export default function ProfilePage({ params }: Props) {
  return (
    <Suspense
      fallback={
        <div role="status" className="h-96 animate-pulse bg-panel">
          <span className="sr-only">Loading profile</span>
        </div>
      }
    >
      <ProfileDetails params={params} />
    </Suspense>
  );
}

/** Keeps the rest of a profile visible when AniList is down. */
async function orElse<T>(load: Promise<T>, fallback: T): Promise<T> {
  try {
    return await load;
  } catch (error) {
    unstable_rethrow(error); // Next.js signals prerendering with errors.
    console.error(error);
    return fallback;
  }
}

async function ProfileDetails({ params }: Pick<Props, "params">) {
  const handle = parseHandle((await params).handle);
  await connection();
  const profile = handle && (await getProfileByHandle(handle));
  if (!profile) notFound();

  const { userId, name, bio, favorites, showList, showCollection } = profile;
  const [viewer, stats, recent, counts, reviews, isProfileOfModerator] =
    await Promise.all([
      getCurrentUser(),
      showList ? getListStats(userId) : null,
      showList ? getRecentEntries(userId, RECENT) : [],
      showCollection ? getCollectionCounts(userId) : null,
      getReviewsBy(userId, REVIEWS),
      isModerator(userId),
    ]);
  const isOwn = viewer?.id === userId;
  const visitor = isOwn ? null : viewer;
  const [friendship, visitorProfile, overlaps, isStaff] = await Promise.all([
    visitor && getFriendship(visitor.id, userId),
    visitor && getOwnProfile(visitor.id),
    visitor && showList ? getOverlaps(visitor.id, [userId]) : null,
    visitor !== null && isModerator(visitor.id),
  ]);
  const overlap = overlaps?.get(userId);
  const ids = [
    ...new Set([
      ...favorites,
      ...[...recent, ...reviews].map((item) => item.mediaId),
    ]),
  ];
  const [anime, picture, cards] = await Promise.all([
    orElse(getMediaByIds(ids), new Map()),
    orElse(pictureUrl(profile.picture, profile.loginImage), null),
    showCollection ? orElse(getCollectionPage(userId, 1), []) : [],
  ]);
  const top = favorites.flatMap((id) => anime.get(id) ?? []);
  const collected = Object.values(counts ?? {}).reduce((a, b) => a + b, 0);
  const banner = top[0]?.bannerImage;

  return (
    <article style={accentStyle(top[0]?.coverImage.color ?? null)}>
      <div className={`relative bg-sky ${banner ? "h-48 sm:h-72" : "h-28"}`}>
        {banner && (
          <Image
            src={banner}
            alt=""
            fill
            preload
            sizes="100vw"
            className="object-cover"
          />
        )}
      </div>
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className={`${TICKET} -mt-16`}>
          <TicketBody>
            <div className="flex min-w-0 flex-1 flex-col gap-5 p-5 sm:flex-row sm:p-8">
              <Avatar name={name} image={picture} size={128} />
              <div className="min-w-0 flex-1">
                <h1 className="font-display text-3xl leading-tight font-extrabold wrap-anywhere sm:text-5xl">
                  {name}
                </h1>
                <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-muted">
                  @{profile.handle}
                  {isProfileOfModerator && <ModeratorBadge />}
                </p>
                {bio && (
                  <p className="mt-4 max-w-prose whitespace-pre-line wrap-anywhere">
                    {bio}
                  </p>
                )}
                {overlap && (
                  <div className="mt-5">
                    <SimilarityBar
                      overlap={overlap}
                      handle={profile.handle}
                      name={name}
                    />
                  </div>
                )}
                <div className="mt-5">
                  {isOwn ? (
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
                      <Link href="/account/profile" className={BUTTON}>
                        Edit profile
                      </Link>
                      <Link
                        href="/friends"
                        className="underline hover:text-accent-ink"
                      >
                        Your friends
                      </Link>
                    </div>
                  ) : friendship &&
                    (visitorProfile || friendship !== "none") ? (
                    <div className="flex flex-wrap gap-3">
                      {friendship === "friends" && (
                        <Link
                          href={conversationHref(userId)}
                          className={`self-start ${BUTTON}`}
                        >
                          Message<span className="sr-only"> {name}</span>
                        </Link>
                      )}
                      <FriendButtons
                        handle={profile.handle}
                        name={name}
                        friendship={friendship}
                      />
                    </div>
                  ) : (
                    <Link
                      href={
                        viewer
                          ? "/friends"
                          : `/sign-in?next=/u/${profile.handle}`
                      }
                      className={BUTTON}
                    >
                      Add friend
                    </Link>
                  )}
                  {friendship === "blocked" && (
                    <p className="mt-3 text-muted">You blocked {name}.</p>
                  )}
                  {visitor && (
                    <div className="mt-4 flex gap-5">
                      {friendship !== "blocked" && (
                        <BlockButton handle={profile.handle} name={name} />
                      )}
                      {isStaff && (
                        <Link
                          href={`/moderation/ban/${userId}`}
                          className="text-sm text-muted underline hover:text-accent-ink"
                        >
                          Ban
                        </Link>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </TicketBody>
          <TicketStub
            stub={
              stats
                ? progressStub(stats)
                : { top: "Anistub", main: "Fan", bottom: "" }
            }
            className="lg:w-44"
          />
        </div>

        {(stats || counts) && (
          <dl className="mt-8 flex flex-wrap gap-x-12 gap-y-4">
            {stats && (
              <>
                <Stat label="Anime completed" value={stats.animeCompleted} />
                {stats.chapters > 0 && (
                  <>
                    <Stat
                      label="Manga completed"
                      value={stats.mangaCompleted}
                    />
                    <Stat
                      label="Chapters read"
                      value={stats.chapters.toLocaleString("en-US")}
                    />
                  </>
                )}
                <Stat
                  label="Average rating"
                  value={stats.averageScore?.toFixed(1) ?? "None yet"}
                />
              </>
            )}
            {counts && <Stat label="Characters collected" value={collected} />}
          </dl>
        )}

        {top.length > 0 && (
          <section className="mt-12">
            <h2 className="mb-5 font-display text-2xl font-bold">
              Favorite anime
            </h2>
            <ol className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-5">
              {top.map((item, index) => (
                <li key={item.id} className="relative">
                  <AnimeCard anime={item} />
                  <span
                    aria-hidden
                    className="pointer-events-none absolute -top-2 -left-2 grid size-12 -rotate-6 place-items-center bg-sun font-display text-2xl font-black text-ink [clip-path:polygon(6%_4%,94%_0,100%_90%,10%_100%,0_52%)]"
                  >
                    {index + 1}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        )}

        {showList && (
          <section className="mt-14">
            <h2 className="mb-5 font-display text-2xl font-bold">
              Recently updated
            </h2>
            {recent.length === 0 ? (
              <p className="text-muted">Nothing on their list yet.</p>
            ) : (
              <div className={CARD_GRID}>
                {recent.flatMap(({ kind, mediaId, status, score }) => {
                  const item = anime.get(mediaId);
                  if (!item) return [];
                  const meta = [
                    STATUS_LABELS[kind][status],
                    score && `rated ${score}`,
                  ]
                    .filter(Boolean)
                    .join(", ");
                  return (
                    <AnimeCard
                      key={mediaId}
                      kind={kind}
                      anime={item}
                      meta={meta}
                    />
                  );
                })}
              </div>
            )}
          </section>
        )}

        {reviews.length > 0 && (
          <section className="mt-14">
            <h2 className="mb-5 font-display text-2xl font-bold">
              Latest reviews
            </h2>
            <ul className="space-y-5">
              {reviews.map((review) => {
                const { kind, mediaId } = review;
                const item = anime.get(mediaId);
                return (
                  <ReviewTicket
                    key={mediaId}
                    isBlocked={friendship === "blocked"}
                    review={review}
                    length={item ? mediaLength(kind, item) : null}
                    footer={
                      !isOwn && (
                        <ReportButton
                          what="review"
                          send={sendReport.bind(null, profile.handle, mediaId)}
                          signInHref={
                            viewer ? null : `/sign-in?next=/${kind}/${mediaId}`
                          }
                        />
                      )
                    }
                  >
                    <h3 className="font-display text-lg leading-tight font-bold">
                      <Link
                        href={`/${kind}/${mediaId}#reviews`}
                        className="hover:text-accent-ink"
                      >
                        {item
                          ? displayTitle(item.title)
                          : `${humanize(kind)} ${mediaId}`}
                      </Link>
                    </h3>
                  </ReviewTicket>
                );
              })}
            </ul>
          </section>
        )}

        {showCollection && (
          <section className="mt-14">
            <h2 className="mb-5 font-display text-2xl font-bold">
              Rarest characters
            </h2>
            {collected === 0 ? (
              <p className="text-muted">No characters collected yet.</p>
            ) : (
              <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
                {cards.slice(0, BEST_CARDS).map(({ copies, ...card }) => (
                  <li key={card.id}>
                    <CharacterCard card={card} copies={copies} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>
    </article>
  );
}

/** Episodes, or chapters for someone who only reads. */
function progressStub({ episodes, chapters }: ListStats) {
  const reads = episodes === 0 && chapters > 0;
  const total = reads ? chapters : episodes;
  const unit = reads ? "chapter" : "episode";
  return {
    top: reads ? "Read" : "Watched",
    main: total.toLocaleString("en-US"),
    bottom: total === 1 ? unit : `${unit}s`,
  };
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div>
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="font-display text-2xl font-extrabold">{value}</dd>
    </div>
  );
}

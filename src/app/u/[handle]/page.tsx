import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound, unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import { cache, Suspense } from "react";
import { AnimeCard, CARD_GRID } from "@/components/anime-card";
import { CharacterCard } from "@/components/character-card";
import {
  CoverRow,
  FavoriteRows,
  TravelPhotos,
  VoiceRow,
} from "@/components/favorite-rows";
import { BlockButton, FriendButtons } from "@/components/friend-buttons";
import { StaffBadge } from "@/components/staff-badge";
import { PhotoEditor } from "@/components/photo-editor";
import { MachineZone, Passport, PassportPhoto } from "@/components/passport";
import QuietLink from "@/components/quiet-link";
import { RemovePicture } from "@/components/remove-picture";
import { ReportButton } from "@/components/report-button";
import { ReviewTicket } from "@/components/review-ticket";
import { SimilarityBar } from "@/components/similarity-bar";
import { StampRow } from "@/components/stamps";
import { TICKET_BUTTON, TicketLabel } from "@/components/ticket-button";
import { accentStyle } from "@/lib/accent";
import {
  getKnownCharacters,
  getMediaByIds,
  getVoicesByIds,
} from "@/lib/anilist";
import { getCurrentUser } from "@/lib/auth";
import { getBan } from "@/lib/ban-data";
import { BADGES, badgeStates } from "@/lib/badges";
import { getFriendship, getOverlaps } from "@/lib/friend-data";
import { displayTitle, humanize } from "@/lib/format";
import { mediaLength, STATUS_LABELS } from "@/lib/list";
import { conversationHref } from "@/lib/messages";
import { sendReport } from "@/lib/review-actions";
import { canUpload } from "@/lib/picture-data";
import { getStaffRole, isModerator } from "@/lib/report-data";
import { sanctionFor } from "@/lib/staff";
import { mayMute } from "@/lib/staff-data";
import { getReviewsBy } from "@/lib/review-data";
import { getCollectionCounts, getOwned } from "@/lib/loot-data";
import { getBadgeFacts, type ListStats } from "@/lib/passport-data";
import {
  FAVORITE_KINDS,
  FAVORITE_NAMES,
  galleryHref,
  parseHandle,
  uploadHref,
  type FavoriteKind,
} from "@/lib/profile";
import {
  getOwnProfile,
  getProfileByHandle,
  getRecentEntries,
} from "@/lib/profile-data";
import type { MediaKind } from "@/lib/types";

type Props = PageProps<"/u/[handle]">;

const BUTTON =
  "inline-block rounded-md bg-accent px-4 py-2 font-semibold text-ink hover:bg-fg hover:text-page";

const RECENT = 12;
const BEST_CARDS = 10;
const REVIEWS = 5;

/** Shared by the page and its title. */
const loadProfile = cache(async (param: string) => {
  const handle = parseHandle(param);
  await connection();
  return handle && getProfileByHandle(handle);
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const profile = await loadProfile((await params).handle).catch((error) => {
    unstable_rethrow(error);
    return null;
  });
  return {
    title: profile ? `${profile.name} (@${profile.handle})` : "Profile",
    description: profile
      ? profile.bio || `What ${profile.name} watches, reads and collects.`
      : undefined,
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
async function orNull<T>(load: Promise<T>): Promise<T | null> {
  try {
    return await load;
  } catch (error) {
    unstable_rethrow(error); // Next.js signals prerendering with errors.
    console.error(error);
    return null;
  }
}

async function ProfileDetails({ params }: Pick<Props, "params">) {
  const profile = await loadProfile((await params).handle);
  if (!profile) notFound();

  const { userId, name, bio, favorites, showList, showCollection } = profile;
  const [viewer, facts, recent, counts, owned, reviews, role] =
    await Promise.all([
      getCurrentUser(),
      // Owners see their page like everyone else does.
      getBadgeFacts(profile, "everyone"),
      showList ? getRecentEntries(userId, RECENT) : [],
      showCollection ? getCollectionCounts(userId) : null,
      showCollection ? getOwned(userId, BEST_CARDS) : [],
      getReviewsBy(userId, REVIEWS),
      getStaffRole(userId),
    ]);
  const isOwn = viewer?.id === userId;
  const visitor = isOwn ? null : viewer;
  const [friendship, visitorProfile, overlaps, isStaff, canMute, isUploader] =
    await Promise.all([
      visitor && getFriendship(visitor.id, userId),
      visitor && getOwnProfile(visitor.id),
      visitor && showList ? getOverlaps(visitor.id, [userId]) : null,
      visitor !== null && isModerator(visitor.id),
      visitor !== null && role !== null && mayMute(visitor.id),
      isOwn && canUpload(userId).then(async (can) => can && !(await getBan(userId))),
    ]);
  const sanction = isStaff ? sanctionFor(role, canMute) : null;
  const overlap = overlaps?.get(userId);

  // Three lists from AniList at most, whatever there is to show.
  const galleryId =
    profile.picture.from === "character" ? profile.picture.galleryId : null;
  const pictureId =
    profile.picture.from === "character" && !galleryId
      ? profile.picture.id
      : null;
  const uploadId =
    profile.picture.from === "upload" ? profile.picture.id : null;
  const mediaIds = [
    ...favorites.anime,
    ...favorites.manga,
    ...[...recent, ...reviews].map((item) => item.mediaId),
  ];
  const characterIds = [
    ...(pictureId ? [pictureId] : []),
    ...favorites.characters,
    ...owned.map((card) => card.characterId),
  ];
  const [media, characters, voices] = await Promise.all([
    orNull(getMediaByIds([...new Set(mediaIds)])),
    orNull(getKnownCharacters([...new Set(characterIds)])),
    orNull(getVoicesByIds(favorites.voices)),
  ]);
  const isOffline = !media || !characters || !voices;
  const picture = pictureId
    ? (characters?.get(pictureId)?.image ?? null)
    : uploadId
      ? uploadHref(uploadId)
      : galleryId
        ? galleryHref(galleryId)
        : profile.loginImage;
  const ofKind = (kind: MediaKind) =>
    favorites[kind].flatMap((id) => {
      const item = media?.get(id);
      return item?.type === kind.toUpperCase() ? [item] : [];
    });
  const topAnime = ofKind("anime");
  const topManga = ofKind("manga");
  const companions = favorites.characters.flatMap(
    (id) => characters?.get(id) ?? [],
  );
  const topVoices = favorites.voices.flatMap((id) => voices?.get(id) ?? []);
  const cards = owned.flatMap(({ characterId, rarity, copies }) => {
    const found = characters?.get(characterId);
    if (!found?.image || !found.series) return [];
    const { id, image, series } = found;
    return [{ id, name: found.name, image, series, rarity, copies }];
  });
  const collected = Object.values(counts ?? {}).reduce((a, b) => a + b, 0);
  const missing = FAVORITE_KINDS.filter((kind) => favorites[kind].length === 0);
  const isBare =
    missing.length === FAVORITE_KINDS.length &&
    recent.length + reviews.length + collected === 0;
  const banner = topAnime[0]?.bannerImage;
  const earned = badgeStates(facts).flatMap(({ badge, status }) =>
    status === "earned" ? [badge] : [],
  );

  return (
    <article style={accentStyle(topAnime[0]?.coverImage.color ?? null)}>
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
        <div className={`relative ${banner ? "-mt-16 sm:-mt-28" : "-mt-16"}`}>
          <Passport
            left={
              <>
                {/* On phones there's no room for the buttons next to the photo. */}
                <div className="grid grid-cols-[auto_minmax(0,1fr)] grid-rows-[auto_1fr] gap-x-4 sm:gap-x-6">
                  {isUploader ? (
                    <PhotoEditor name={name} image={picture} />
                  ) : (
                    <div className="sm:row-span-2">
                      <PassportPhoto name={name} image={picture} />
                    </div>
                  )}
                  <div>
                    <h1 className="font-display text-2xl leading-tight font-extrabold wrap-anywhere sm:text-4xl xl:text-5xl">
                      {name}
                    </h1>
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-muted">
                      <span className="wrap-anywhere">@{profile.handle}</span>
                      {role && <StaffBadge role={role} />}
                    </p>
                  </div>
                  <div className="col-span-2 mt-4 flex flex-wrap content-start gap-2 sm:col-span-1 sm:col-start-2">
                    {showList && recent.length > 0 && (
                      <QuietLink
                        href={`/u/${profile.handle}/list`}
                        className={TICKET_BUTTON}
                      >
                        <TicketLabel icon="list">See full list</TicketLabel>
                      </QuietLink>
                    )}
                    {isOwn ? (
                      <>
                        <Link href="/account/profile" className={TICKET_BUTTON}>
                          <TicketLabel icon="edit">Edit profile</TicketLabel>
                        </Link>
                        <Link href="/friends" className={TICKET_BUTTON}>
                          <TicketLabel icon="friends">Your friends</TicketLabel>
                        </Link>
                      </>
                    ) : friendship &&
                      (visitorProfile || friendship !== "none") ? (
                      <>
                        {friendship === "friends" && (
                          <Link
                            href={conversationHref(userId)}
                            className={TICKET_BUTTON}
                          >
                            <TicketLabel icon="message">
                              Message<span className="sr-only"> {name}</span>
                            </TicketLabel>
                          </Link>
                        )}
                        <FriendButtons
                          handle={profile.handle}
                          name={name}
                          friendship={friendship}
                          isTickets
                        />
                      </>
                    ) : (
                      <Link
                        href={
                          viewer
                            ? "/friends"
                            : `/sign-in?next=/u/${profile.handle}`
                        }
                        className={TICKET_BUTTON}
                      >
                        <TicketLabel icon="add">Add friend</TicketLabel>
                      </Link>
                    )}
                    {visitor && friendship !== "blocked" && (
                      <BlockButton handle={profile.handle} name={name} />
                    )}
                    {sanction && (
                      <Link
                        href={`/moderation/ban/${userId}`}
                        className={TICKET_BUTTON}
                      >
                        <TicketLabel icon="ban">
                          {sanction === "mute" ? "Mute" : "Ban"}
                          <span className="sr-only"> {name}</span>
                        </TicketLabel>
                      </Link>
                    )}
                    {sanction && (
                      <RemovePicture
                        userId={userId}
                        name={name}
                        pictureId={uploadId}
                      />
                    )}
                    {friendship === "blocked" && (
                      <p className="basis-full text-muted">
                        You blocked {name}.
                      </p>
                    )}
                  </div>
                </div>
                {facts.list && <Numbers stats={facts.list} />}
                {bio && (
                  <p className="mt-5 max-w-prose whitespace-pre-line wrap-anywhere">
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
                <MachineZone
                  name={name}
                  handle={profile.handle}
                  joinedAt={profile.joinedAt}
                />
              </>
            }
            right={
              <section>
                <div className="mb-5 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <h2 className="font-display text-2xl font-bold">Stamps</h2>
                  <Link
                    href={`/u/${profile.handle}/stamps`}
                    className="font-semibold underline hover:text-accent-ink"
                  >
                    See all {BADGES.length}
                    <span className="sr-only"> stamps</span>
                  </Link>
                </div>
                <StampRow badges={earned.toReversed()} />
                {earned.length === 0 && (
                  <p className="mt-5 text-muted">No stamps yet.</p>
                )}
              </section>
            }
          />
        </div>

        {isOffline && (
          <p className="mt-8 text-muted">
            AniList, where our pictures come from, isn&apos;t responding, so
            parts of this page are missing for now.
          </p>
        )}
        {isOwn && missing.length > 0 && <FavoritesHint missing={missing} />}
        {!isOwn && isBare && (
          <p className="mt-10 text-center text-muted">
            The rest of this trip is still ahead. Come back later for more.
          </p>
        )}

        <FavoriteRows>
          {companions.length > 0 && <TravelPhotos characters={companions} />}
          {topVoices.length > 0 && <VoiceRow voices={topVoices} />}
          {topAnime.length > 0 && <CoverRow kind="anime" media={topAnime} />}
          {topManga.length > 0 && <CoverRow kind="manga" media={topManga} />}
        </FavoriteRows>

        {media && recent.length > 0 && (
          <section className="mt-14">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <h2 className="font-display text-2xl font-bold">
                Recently updated
              </h2>
              <QuietLink
                href={`/u/${profile.handle}/list`}
                className="inline-block rounded-md border border-line px-4 py-2 font-semibold hover:border-accent hover:text-accent-ink"
              >
                See full list
              </QuietLink>
            </div>
            <div className={CARD_GRID}>
              {recent.flatMap(({ kind, mediaId, status, score }) => {
                const item = media.get(mediaId);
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
                const item = media?.get(mediaId);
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

        {characters && collected > 0 && (
          <section className="mt-14">
            <h2 className="mb-5 font-display text-2xl font-bold">
              Rarest characters
              <span className="ml-3 font-sans text-base font-normal text-muted">
                {collected.toLocaleString("en-US")} collected
              </span>
            </h2>
            <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
              {cards.map(({ copies, ...card }) => (
                <li key={card.id}>
                  <CharacterCard card={card} copies={copies} />
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </article>
  );
}

function Numbers({ stats }: { stats: ListStats }) {
  const numbers = [
    ["Episodes watched", stats.episodes],
    ["Anime finished", stats.animeCompleted],
    ["Chapters read", stats.chapters],
    ["Average rating", stats.averageScore?.toFixed(1) ?? "None yet"],
  ] as const;
  return (
    <dl className="mt-6 grid grid-cols-2 gap-x-4 gap-y-3 border-y border-line py-4 sm:grid-cols-4">
      {numbers.map(([label, value]) => (
        <div key={label} className="flex flex-col-reverse justify-end">
          <dt className="text-xs text-muted">{label}</dt>
          <dd className="font-display text-xl leading-tight font-extrabold">
            {value.toLocaleString("en-US")}
          </dd>
        </div>
      ))}
    </dl>
  );
}

// British lists have no comma before "and", like the rest of the site.
const list = new Intl.ListFormat("en-GB", { type: "conjunction" });

/** Only for whose page it is. */
function FavoritesHint({ missing }: { missing: FavoriteKind[] }) {
  const isAll = missing.length === FAVORITE_KINDS.length;
  return (
    <div className="mt-8 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-lg border-2 border-dashed border-line px-5 py-4">
      <p className="max-w-prose">
        <b className="font-display text-lg">
          {isAll ? "Who are you traveling with?" : "There's room for more."}
        </b>
        <br />
        Add your favorite{" "}
        {list.format(missing.map((kind) => FAVORITE_NAMES[kind]))}. Only you see
        this.
      </p>
      <Link href="/account/profile#favorites" className={BUTTON}>
        Add favorites
      </Link>
    </div>
  );
}

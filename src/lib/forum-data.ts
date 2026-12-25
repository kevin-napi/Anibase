import "server-only";
import {
  and,
  asc,
  avg,
  count,
  countDistinct,
  desc,
  eq,
  exists,
  gt,
  ilike,
  inArray,
  isNotNull,
  isNull,
  lt,
  max,
  min,
  ne,
  notInArray,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import { getDb } from "@/db";
import {
  episodeRating,
  episodeTopic,
  image,
  moderator,
  notification,
  notificationSettings,
  poll,
  pollOption,
  pollVote,
  post,
  postLog,
  postReport,
  reportLog,
  profile,
  topic,
  user,
} from "@/db/schema";
import {
  NO_PROFILE,
  POSTS_PER_PAGE,
  TOPICS_PER_PAGE,
  type PollInput,
  type PostInput,
} from "./forum";
import { episodeTitle } from "./episodes";
import { keepEditedPost, keepPost } from "./kept-data";
import { quoteHeading } from "./post-text";
import { parsePicture, type Picture } from "./profile";
import { REPORTS_PER_DAY, type ReportReason } from "./review";
import { containing } from "./text";
import type { Airing } from "./types";
import { STAFF_ROLE, type StaffRole } from "./staff";

// Callers must pass the id of the signed-in user when writing, never one from
// the browser.

type Db = NonNullable<ReturnType<typeof getDb>>;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

function requireDb() {
  const db = getDb();
  if (!db) throw new Error("DATABASE_URL is not set");
  return db;
}

/** A person as others see them; null without a public profile. */
export type Author = {
  handle: string;
  name: string;
  picture: Picture;
  loginImage: string | null;
} | null;

export const AUTHOR_FIELDS = {
  handle: profile.handle,
  name: profile.name,
  picture: profile.picture,
  loginImage: user.image,
};

type AuthorRow = {
  handle: string | null;
  name: string | null;
  picture: string | null;
  loginImage: string | null;
};

export const toAuthor = ({
  handle,
  name,
  picture,
  loginImage,
}: AuthorRow): Author =>
  handle === null || name === null
    ? null
    : { handle, name, picture: parsePicture(picture), loginImage };

// Topics ------------------------------------------------------------------

/**
 * Whether a topic has a post like that. Not with "exists": next to an "or",
 * Postgres then reads every post there is instead of looking one up.
 */
const hasPost = (condition: SQL = sql`true`) =>
  sql`(select 1 from ${post} where ${post.topicId} = ${topic.id} and ${condition} limit 1) is not null`;

const isAboutEpisode = sql`(select 1 from ${episodeTopic} where ${episodeTopic.topicId} = ${topic.id}) is not null`;

/** Hides removed topics, and ones whose every writer deleted their account. */
const isVisible = and(isNull(topic.removedAt), or(hasPost(), isAboutEpisode));

/** What a topic about an episode shows instead of an opening post. */
export type TopicEpisode = {
  mediaId: number;
};

const EPISODE_FIELDS = {
  mediaId: episodeTopic.mediaId,
};

export type TopicSummary = {
  id: number;
  board: string;
  title: string;
  isPinned: boolean;
  isLocked: boolean;
  hasPoll: boolean;
  /** Who started it. */
  author: Author;
  /** Set for topics the site started itself. */
  episode: TopicEpisode | null;
  createdAt: Date;
  lastPostAt: Date;
  replies: number;
};

const TOPIC_FIELDS = {
  id: topic.id,
  board: topic.board,
  title: topic.title,
  isPinned: topic.isPinned,
  isLocked: topic.isLocked,
  createdAt: topic.createdAt,
  lastPostAt: topic.lastPostAt,
  hasPoll: isNotNull(poll.topicId).mapWith(Boolean),
  posts:
    sql`(select count(*) from ${post} where ${post.topicId} = ${topic.id})`.mapWith(
      Number,
    ),
  // Grouped, so it's null as a whole for other topics.
  episode: EPISODE_FIELDS,
  ...AUTHOR_FIELDS,
};

const selectTopics = () =>
  requireDb()
    .select(TOPIC_FIELDS)
    .from(topic)
    .leftJoin(episodeTopic, eq(episodeTopic.topicId, topic.id))
    .leftJoin(poll, eq(poll.topicId, topic.id))
    .leftJoin(profile, eq(profile.userId, topic.userId))
    .leftJoin(user, eq(user.id, topic.userId))
    .$dynamic();

type TopicRow = Awaited<ReturnType<typeof selectTopics>>[number];

function toSummary(row: TopicRow): TopicSummary {
  const { handle, name, picture, loginImage, posts, ...rest } = row;
  return {
    ...rest,
    author: toAuthor({ handle, name, picture, loginImage }),
    // These have no opening post.
    replies: rest.episode ? posts : Math.max(posts - 1, 0),
  };
}

/** One page of a board: pinned topics first, then the latest discussions. */
export async function getTopics(
  board: string,
  page: number,
): Promise<TopicSummary[]> {
  const rows = await selectTopics()
    .where(and(eq(topic.board, board), isVisible))
    .orderBy(desc(topic.isPinned), desc(topic.lastPostAt), desc(topic.id))
    .limit(TOPICS_PER_PAGE)
    .offset((page - 1) * TOPICS_PER_PAGE);
  return rows.map(toSummary);
}

/** The latest discussions on every board. Episodes need a reply first. */
export async function getLatestTopics(limit: number): Promise<TopicSummary[]> {
  const rows = await selectTopics()
    .where(
      and(
        isVisible,
        or(isNull(episodeTopic.topicId), hasPost(isNull(post.removedAt))),
      ),
    )
    .orderBy(desc(topic.lastPostAt), desc(topic.id))
    .limit(limit);
  return rows.map(toSummary);
}

export type FoundTopic = TopicSummary & {
  /** The first post that fits, and how many come before it in its topic. */
  match: { postId: number; body: string; before: number } | null;
};

/** How long a search may take. */
const SEARCH_MS = 2000;
/** How many may run at once, so there are connections left for the rest. */
const MAX_SEARCHES = 2;
let searches = 0;

/**
 * Topics with a post that has every word in it or in the topic's title. Ones
 * whose title has them all come first, then the latest discussions. Null when
 * it takes too long or too many are running: common words are in a lot of
 * posts, and the rest of the site has to keep working.
 */
export async function searchTopics(
  { words, board }: { words: string[]; board: string | null },
  page: number,
  /** Whose blocked people's posts to leave out. */
  viewerId: string | null,
): Promise<{ topics: FoundTopic[]; total: number } | null> {
  const patterns = words.map(containing);
  const inTitle = and(...patterns.map((text) => ilike(topic.title, text)))!;
  // The indexes find the posts with the longest word, as that's likely the
  // rarest, and then the others are looked for in those.
  const [rarest, ...others] = patterns.toSorted((a, b) => b.length - a.length);
  const isBlocked = viewerId
    ? sql`exists (select 1 from "block" b where b.user_id = ${viewerId} and b.blocked_id = p.user_id)`
    : sql`false`;
  const isMatch = and(
    sql`p.removed_at is null`,
    sql`not ${isBlocked}`,
    ...others.map(
      (text) => sql`(t.title ilike ${text} or p.body ilike ${text})`,
    ),
  );
  const from = sql`select p.id, p.topic_id from "post" p join "topic" t on t.id = p.topic_id`;
  // The first post in each topic that fits.
  const matches = sql`(
    select hit.topic_id, min(hit.id) as post_id from (
      ${from} where p.body ilike ${rarest} and ${isMatch}
      union all
      ${from} where t.title ilike ${rarest} and ${isMatch}
    ) hit group by hit.topic_id
  ) "match"`;
  const matchId = sql<number | null>`"match".post_id`;
  const ofMatch = (what: SQL, condition: SQL) =>
    sql`(select ${what} from "post" m where ${condition})`;
  if (searches >= MAX_SEARCHES) return null;
  searches++;
  const rows = await requireDb()
    .transaction(async (tx) => {
      await tx.execute(
        sql`set local statement_timeout = ${sql.raw(String(SEARCH_MS))}`,
      );
      return await tx
        .select({
          ...TOPIC_FIELDS,
          matchId,
          matchBody: sql<
            string | null
          >`${ofMatch(sql`m.body`, sql`m.id = ${matchId}`)}`,
          matchBefore: ofMatch(
            sql`count(*)`,
            sql`m.topic_id = ${topic.id} and m.id < ${matchId}`,
          ).mapWith(Number),
          total: sql`count(*) over ()`.mapWith(Number),
        })
        .from(topic)
        .leftJoin(episodeTopic, eq(episodeTopic.topicId, topic.id))
        .leftJoin(poll, eq(poll.topicId, topic.id))
        .leftJoin(profile, eq(profile.userId, topic.userId))
        .leftJoin(user, eq(user.id, topic.userId))
        .leftJoin(matches, sql`"match".topic_id = ${topic.id}`)
        .where(
          and(
            isVisible,
            board ? eq(topic.board, board) : undefined,
            or(inTitle, isNotNull(matchId)),
          ),
        )
        .orderBy(desc(inTitle), desc(topic.lastPostAt), desc(topic.id))
        .limit(TOPICS_PER_PAGE)
        .offset((page - 1) * TOPICS_PER_PAGE);
    })
    .catch((error) => {
      if (error?.cause?.code === "57014") return null;
      throw error;
    })
    .finally(() => searches--);
  if (!rows) return null;
  return {
    total: rows[0]?.total ?? 0,
    topics: rows.map(({ matchId, matchBody, matchBefore, ...row }) => ({
      ...toSummary(row),
      match:
        matchId === null || matchBody === null
          ? null
          : { postId: matchId, body: matchBody, before: matchBefore },
    })),
  };
}

/** Opens topics for episodes without one, and corrects when the others aired. */
export async function insertEpisodeTopics(schedule: Airing[]) {
  // AniList can list an episode twice, such as when pages shift in between.
  const airings = [
    ...new Map(schedule.map((it) => [`${it.id} ${it.episode}`, it])).values(),
  ];
  const findChanges = async (db: Db | Tx) => {
    const ids = [...new Set(airings.map(({ id }) => id))];
    const rows = await db
      .select({
        id: episodeTopic.mediaId,
        episode: episodeTopic.episode,
        topicId: topic.id,
        createdAt: topic.createdAt,
      })
      .from(episodeTopic)
      .innerJoin(topic, eq(topic.id, episodeTopic.topicId))
      .where(inArray(episodeTopic.mediaId, ids));
    const known = new Map(
      rows.map((row) => [`${row.id} ${row.episode}`, row] as const),
    );
    return airings.flatMap((airing) => {
      const old = known.get(`${airing.id} ${airing.episode}`);
      const airedAt = new Date(airing.airingAt * 1000);
      return old?.createdAt.getTime() === airedAt.getTime()
        ? []
        : [{ airing, airedAt, topicId: old?.topicId }];
    });
  };
  if (airings.length === 0 || (await findChanges(requireDb())).length === 0) {
    return;
  }
  await requireDb().transaction(async (tx) => {
    // One at a time; visitors come at the same moment. The others can go.
    const { rows } = await tx.execute<{ is_mine: boolean }>(
      sql`select pg_try_advisory_xact_lock(hashtextextended('episode topics', 0)) as is_mine`,
    );
    if (!rows[0].is_mine) return;
    for (const { airing, airedAt, topicId: known } of await findChanges(tx)) {
      if (known !== undefined) {
        // It was postponed after the topic opened.
        await tx
          .update(topic)
          .set({ createdAt: airedAt })
          .where(eq(topic.id, known));
        await refreshLastPost(tx, known);
        continue;
      }
      const [{ topicId }] = await tx
        .insert(topic)
        .values({
          board: "episodes",
          title: episodeTitle(airing),
          createdAt: airedAt,
          lastPostAt: airedAt,
        })
        .returning({ topicId: topic.id });
      await tx.insert(episodeTopic).values({
        topicId,
        mediaId: airing.id,
        episode: airing.episode,
      });
    }
  });
}

/** The topics about an anime's latest episodes, newest first. */
export async function getEpisodeTopics(mediaId: number, limit: number) {
  return requireDb()
    .select({
      id: topic.id,
      episode: episodeTopic.episode,
      ratings: count(episodeRating.score),
      average: avg(episodeRating.score).mapWith(Number),
    })
    .from(topic)
    .innerJoin(episodeTopic, eq(episodeTopic.topicId, topic.id))
    .leftJoin(episodeRating, eq(episodeRating.topicId, topic.id))
    .where(and(eq(episodeTopic.mediaId, mediaId), isNull(topic.removedAt)))
    .groupBy(topic.id, episodeTopic.episode)
    .orderBy(desc(episodeTopic.episode))
    .limit(limit);
}

export type EpisodeRatings = {
  /** How many people gave each score, from 1 to 5. */
  counts: number[];
  /** What this person gave it. */
  own: number | null;
};

export async function getRatings(
  topicId: number,
  userId: string | undefined,
): Promise<EpisodeRatings> {
  const rows = await requireDb()
    .select({
      score: episodeRating.score,
      count: count(),
      isOwn: userId
        ? sql<boolean>`bool_or(${episodeRating.userId} = ${userId})`
        : sql<boolean>`false`,
    })
    .from(episodeRating)
    .where(eq(episodeRating.topicId, topicId))
    .groupBy(episodeRating.score);
  const counts = [0, 0, 0, 0, 0];
  for (const row of rows) counts[row.score - 1] = row.count;
  return { counts, own: rows.find((row) => row.isOwn)?.score ?? null };
}

/** Rates an episode, or changes someone's rating of it. */
export async function saveRating(
  userId: string,
  topicId: number,
  score: number,
) {
  await requireDb().transaction(async (tx) => {
    const [open] = await tx
      .select({ id: topic.id })
      .from(topic)
      .innerJoin(episodeTopic, eq(episodeTopic.topicId, topic.id))
      .where(
        and(
          eq(topic.id, topicId),
          eq(topic.isLocked, false),
          isNull(topic.removedAt),
        ),
      )
      .for("share", { of: topic });
    if (!open) throw new PostError("This episode can't be rated any more.");
    await tx
      .insert(episodeRating)
      .values({ topicId, userId, score })
      .onConflictDoUpdate({
        target: [episodeRating.topicId, episodeRating.userId],
        set: { score },
      });
  });
}

/** How many topics each board has. Boards without any are left out. */
export async function countTopics(): Promise<Map<string, number>> {
  const rows = await requireDb()
    .select({ board: topic.board, count: count() })
    .from(topic)
    .where(isVisible)
    .groupBy(topic.board);
  return new Map(rows.map((row) => [row.board, row.count]));
}

export type Topic = Omit<TopicSummary, "author" | "replies"> & {
  userId: string | null;
  posts: number;
};

export async function getTopic(id: number): Promise<Topic | null> {
  const [row] = await requireDb()
    .select({
      id: topic.id,
      board: topic.board,
      title: topic.title,
      userId: topic.userId,
      isPinned: topic.isPinned,
      isLocked: topic.isLocked,
      createdAt: topic.createdAt,
      lastPostAt: topic.lastPostAt,
      hasPoll: TOPIC_FIELDS.hasPoll,
      posts: TOPIC_FIELDS.posts,
      episode: EPISODE_FIELDS,
    })
    .from(topic)
    .leftJoin(episodeTopic, eq(episodeTopic.topicId, topic.id))
    .leftJoin(poll, eq(poll.topicId, topic.id))
    .where(and(eq(topic.id, id), isVisible));
  return row ?? null;
}

export async function setTopicFlags(
  id: number,
  flags: { isPinned: boolean } | { isLocked: boolean },
) {
  await requireDb().update(topic).set(flags).where(eq(topic.id, id));
}

// Posts -------------------------------------------------------------------

export type PostImage = { id: string; width: number; height: number };

export type Post = {
  id: number;
  userId: string;
  author: Author;
  /** What the writer does here. Null for most. */
  role: StaffRole | null;
  /** Empty once removed. */
  body: string;
  images: PostImage[];
  isOpening: boolean;
  isRemoved: boolean;
  createdAt: Date;
  editedAt: Date | null;
};

async function getImages(postIds: number[]): Promise<Map<number, PostImage[]>> {
  if (postIds.length === 0) return new Map();
  const rows = await requireDb()
    .select({
      postId: image.postId,
      id: image.id,
      width: image.width,
      height: image.height,
    })
    .from(image)
    .where(inArray(image.postId, postIds))
    .orderBy(image.position);
  return Map.groupBy(rows, (row) => row.postId!);
}

/** One page of a topic, oldest first. */
export async function getPosts(topicId: number, page: number): Promise<Post[]> {
  const rows = await requireDb()
    .select({
      id: post.id,
      userId: post.userId,
      body: post.body,
      isOpening: post.isOpening,
      createdAt: post.createdAt,
      editedAt: post.editedAt,
      removedAt: post.removedAt,
      role: STAFF_ROLE,
      ...AUTHOR_FIELDS,
    })
    .from(post)
    .innerJoin(user, eq(user.id, post.userId))
    .leftJoin(profile, eq(profile.userId, post.userId))
    .leftJoin(moderator, eq(moderator.userId, post.userId))
    .where(eq(post.topicId, topicId))
    .orderBy(asc(post.id))
    .limit(POSTS_PER_PAGE)
    .offset((page - 1) * POSTS_PER_PAGE);
  const images = await getImages(
    rows.filter((row) => !row.removedAt).map((row) => row.id),
  );
  return rows.map(
    ({ handle, name, picture, loginImage, removedAt, ...row }) => ({
      ...row,
      author: toAuthor({ handle, name, picture, loginImage }),
      // What was removed must not reach the browser at all.
      body: removedAt ? "" : row.body,
      images: images.get(row.id) ?? [],
      isRemoved: removedAt !== null,
    }),
  );
}

/**
 * How many posts come before one in its topic. Spelled out: Drizzle leaves the
 * table off here, which would compare each earlier post with itself.
 */
export const POSTS_BEFORE =
  sql`(select count(*) from post earlier where earlier.topic_id = "post"."topic_id" and earlier.id < "post"."id")`.mapWith(
    Number,
  );

/** Which topic a post is in and how many posts come before it. */
export async function findPost(
  id: number,
): Promise<{ topicId: number; before: number } | null> {
  const [row] = await requireDb()
    .select({
      topicId: post.topicId,
      before: POSTS_BEFORE,
    })
    .from(post)
    .where(eq(post.id, id));
  return row ?? null;
}

/** Null if it's gone. */
export async function getPostWriter(id: number): Promise<string | null> {
  const [row] = await requireDb()
    .select({ userId: post.userId })
    .from(post)
    .where(eq(post.id, id));
  return row?.userId ?? null;
}

/** Null if nobody started it, or they deleted their account. */
export async function getTopicStarter(id: number): Promise<string | null> {
  const [row] = await requireDb()
    .select({ userId: topic.userId })
    .from(topic)
    .where(eq(topic.id, id));
  return row?.userId ?? null;
}

const MINUTE = 60_000;
const MAX_TOPICS_PER_HOUR = 5;
const MAX_POSTS_PER_10_MINUTES = 15;

/** Thrown inside a transaction to undo it and show why. */
export class PostError extends Error {}

/** Makes this person's other requests of the same kind wait for this one. */
export const lockUser = (tx: Tx, userId: string) =>
  tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${userId}, 0))`);

/** Slows down floods. */
async function checkPace(tx: Tx, userId: string, isTopic: boolean) {
  await lockUser(tx, userId);
  const since = (minutes: number) => new Date(Date.now() - minutes * MINUTE);
  await tx
    .delete(postLog)
    .where(and(eq(postLog.userId, userId), lt(postLog.createdAt, since(60))));
  const [row] = await tx
    .select({
      topics: count(sql`case when ${postLog.isTopic} then 1 end`),
      recent: count(
        sql`case when ${gt(postLog.createdAt, since(10))} then 1 end`,
      ),
    })
    .from(postLog)
    .where(eq(postLog.userId, userId));
  if (isTopic && row.topics >= MAX_TOPICS_PER_HOUR) {
    throw new PostError(
      `You can start ${MAX_TOPICS_PER_HOUR} topics an hour. Try again later.`,
    );
  }
  if (row.recent >= MAX_POSTS_PER_10_MINUTES) {
    throw new PostError(
      "You're posting very fast. Try again in a few minutes.",
    );
  }
  await tx.insert(postLog).values({ userId, isTopic });
}

/** Moves a topic back to where its newest visible post puts it. */
async function refreshLastPost(tx: Tx, topicId: number) {
  // Waits for replies that are being saved, so they count.
  const [{ createdAt }] = await tx
    .select({ createdAt: topic.createdAt })
    .from(topic)
    .where(eq(topic.id, topicId))
    .for("update");
  const [newest] = await tx
    .select({ at: max(post.createdAt) })
    .from(post)
    .where(and(eq(post.topicId, topicId), isNull(post.removedAt)));
  // A postponed episode can have replies from before it aired.
  const lastPostAt = newest.at && newest.at > createdAt ? newest.at : createdAt;
  await tx.update(topic).set({ lastPostAt }).where(eq(topic.id, topicId));
}

/** Gives a post exactly these pictures, in this order. */
async function attachImages(
  tx: Tx,
  userId: string,
  postId: number,
  ids: string[],
) {
  await tx
    .delete(image)
    .where(
      and(
        eq(image.postId, postId),
        ids.length > 0 ? notInArray(image.id, ids) : undefined,
      ),
    );
  for (const [position, id] of ids.entries()) {
    const attached = await tx
      .update(image)
      .set({ postId, position })
      .where(
        and(
          eq(image.id, id),
          eq(image.userId, userId),
          or(isNull(image.postId), eq(image.postId, postId)),
        ),
      )
      .returning({ id: image.id });
    if (attached.length === 0) {
      throw new PostError("One of the images didn't upload. Add it again.");
    }
  }
}

async function insertPoll(
  tx: Tx,
  topicId: number,
  { question, options }: PollInput,
) {
  await tx.insert(poll).values({ topicId, question });
  await tx
    .insert(pollOption)
    .values(options.map((text, position) => ({ topicId, position, text })));
}

/** People hear about new topics from getNewTopics, so there's nobody to tell. */
export async function insertTopic(
  userId: string,
  board: string,
  title: string,
  { body, images }: PostInput,
  pollInput: PollInput | null,
): Promise<number> {
  return requireDb().transaction(async (tx) => {
    await checkPace(tx, userId, true);
    const [{ topicId }] = await tx
      .insert(topic)
      .values({ userId, board, title })
      .returning({ topicId: topic.id });
    const [{ postId }] = await tx
      .insert(post)
      .values({ topicId, userId, body, isOpening: true })
      .returning({ postId: post.id });
    await attachImages(tx, userId, postId, images);
    if (pollInput) await insertPoll(tx, topicId, pollInput);
    return topicId;
  });
}

/** Also notifies whoever started the topic and the writers of quoted posts. */
export async function insertReply(
  userId: string,
  topicId: number,
  { body, images }: PostInput,
  quotedIds: number[],
): Promise<number> {
  return requireDb().transaction(async (tx) => {
    await checkPace(tx, userId, false);
    const open = await tx
      .update(topic)
      .set({ lastPostAt: new Date() })
      .where(
        and(
          eq(topic.id, topicId),
          eq(topic.isLocked, false),
          isNull(topic.removedAt),
        ),
      )
      .returning({ starterId: topic.userId });
    if (open.length === 0) {
      throw new PostError("This topic is closed for new replies.");
    }
    const [{ postId }] = await tx
      .insert(post)
      .values({ topicId, userId, body })
      .returning({ postId: post.id });
    await attachImages(tx, userId, postId, images);

    const quoted = await tx
      .select({ userId: post.userId, name: profile.name })
      .from(post)
      .leftJoin(profile, eq(profile.userId, post.userId))
      .where(
        and(
          eq(post.topicId, topicId),
          inArray(post.id, quotedIds),
          isNull(post.removedAt),
        ),
      );
    const people = new Map<string, boolean>(); // To whether they're quoted.
    const [{ starterId }] = open;
    if (starterId) people.set(starterId, false);
    for (const { userId: id, name } of quoted) {
      // The browser says which posts were quoted; the reply has to agree.
      if (body.includes(quoteHeading(name ?? NO_PROFILE))) people.set(id, true);
    }
    people.delete(userId);
    if (people.size > 0) {
      const optedOut = await tx
        .select({ id: notificationSettings.userId })
        .from(notificationSettings)
        .where(
          and(
            inArray(notificationSettings.userId, [...people.keys()]),
            eq(notificationSettings.replies, false),
          ),
        );
      for (const { id } of optedOut) people.delete(id);
    }
    if (people.size > 0) {
      await tx
        .insert(notification)
        .values(
          [...people].map(([id, isQuote]) => ({ userId: id, postId, isQuote })),
        );
    }
    return postId;
  });
}

/** A post its writer may still change: not removed, in an open topic. */
const isEditable = (userId: string, postId: number) =>
  and(
    eq(post.id, postId),
    eq(post.userId, userId),
    isNull(post.removedAt),
    exists(
      sql`(select 1 from ${topic} where ${topic.id} = ${post.topicId} and not ${topic.isLocked} and ${topic.removedAt} is null)`,
    ),
  );

/**
 * Moderators' decisions and reports wait until the transaction is done. Those
 * decisions lock the post before the topic too.
 */
async function lockEditable(tx: Tx, userId: string, postId: number) {
  const [row] = await tx
    .select({ topicId: post.topicId, isOpening: post.isOpening })
    .from(post)
    .where(isEditable(userId, postId))
    .for("update");
  return row;
}

const NOT_EDITABLE = "This post can't be changed any more.";

export async function updatePost(
  userId: string,
  postId: number,
  { body, images }: PostInput,
) {
  await requireDb().transaction(async (tx) => {
    if (!(await lockEditable(tx, userId, postId))) {
      throw new PostError(NOT_EDITABLE);
    }
    await keepEditedPost(tx, userId, postId);
    await tx
      .update(post)
      .set({ body, editedAt: new Date() })
      .where(eq(post.id, postId));
    await attachImages(tx, userId, postId, images);
  });
}

/**
 * Deletes someone's own post. An opening post takes its topic along, so that's
 * only possible while nobody has replied. Returns whether the topic is gone.
 */
export async function deletePost(
  userId: string,
  postId: number,
): Promise<boolean> {
  return requireDb().transaction(async (tx) => {
    const target = await lockEditable(tx, userId, postId);
    if (!target) throw new PostError(NOT_EDITABLE);
    if (!target.isOpening) {
      await keepPost(tx, userId, postId);
      await tx.delete(post).where(eq(post.id, postId));
      await refreshLastPost(tx, target.topicId);
      return false;
    }
    // Locks out replies until this is done.
    await tx
      .select({ id: topic.id })
      .from(topic)
      .where(eq(topic.id, target.topicId))
      .for("update");
    const replies = await tx
      .select({ id: post.id })
      .from(post)
      .where(and(eq(post.topicId, target.topicId), ne(post.id, postId)))
      .limit(1);
    if (replies.length > 0) {
      throw new PostError("People have replied, so this topic has to stay.");
    }
    await keepPost(tx, userId, postId);
    await tx.delete(topic).where(eq(topic.id, target.topicId));
    return true;
  });
}

// Polls -------------------------------------------------------------------

export type Poll = {
  question: string;
  isClosed: boolean;
  options: { text: string; votes: number }[];
  /** The option this person chose, by its place in the list. */
  choice: number | null;
};

export async function getPoll(
  topicId: number,
  userId: string | undefined,
): Promise<Poll | null> {
  const db = requireDb();
  const [[row], options, own] = await Promise.all([
    db.select().from(poll).where(eq(poll.topicId, topicId)),
    db
      .select({ text: pollOption.text, votes: count(pollVote.userId) })
      .from(pollOption)
      .leftJoin(
        pollVote,
        and(
          eq(pollVote.topicId, pollOption.topicId),
          eq(pollVote.position, pollOption.position),
        ),
      )
      .where(eq(pollOption.topicId, topicId))
      .groupBy(pollOption.topicId, pollOption.position)
      .orderBy(pollOption.position),
    userId
      ? db
          .select({ position: pollVote.position })
          .from(pollVote)
          .where(
            and(eq(pollVote.topicId, topicId), eq(pollVote.userId, userId)),
          )
      : [],
  ]);
  if (!row) return null;
  return {
    question: row.question,
    isClosed: row.closedAt !== null,
    options,
    choice: own[0]?.position ?? null,
  };
}

const isOwnTopic = (userId: string, topicId: number) =>
  and(eq(topic.id, topicId), eq(topic.userId, userId), isNull(topic.removedAt));

const isOpeningOf = (topicId: number) =>
  and(eq(post.topicId, topicId), eq(post.isOpening, true));

/** Before the topic, because moderators' decisions lock them in that order. */
async function lockOpening(tx: Tx, topicId: number) {
  const [opening] = await tx
    .select({ id: post.id })
    .from(post)
    .where(isOpeningOf(topicId))
    .for("update");
  return opening?.id;
}

/** A new title or poll counts as an edit, so it can be reported again. */
const markEdited = (tx: Tx, topicId: number) =>
  tx.update(post).set({ editedAt: new Date() }).where(isOpeningOf(topicId));

/** Adds a poll to someone's own topic that has none yet. */
export async function addPoll(
  userId: string,
  topicId: number,
  input: PollInput,
) {
  await requireDb().transaction(async (tx) => {
    const openingId = await lockOpening(tx, topicId);
    const [own] = await tx
      .select({ id: topic.id })
      .from(topic)
      .where(and(isOwnTopic(userId, topicId), eq(topic.isLocked, false)))
      .for("update");
    if (!own) throw new PostError("You can't add a poll to this topic.");
    const [existing] = await tx
      .select({ topicId: poll.topicId })
      .from(poll)
      .where(eq(poll.topicId, topicId));
    if (existing) throw new PostError("This topic already has a poll.");
    if (openingId) await keepEditedPost(tx, userId, openingId);
    await insertPoll(tx, topicId, input);
    await markEdited(tx, topicId);
  });
}

/** Casts or changes a vote. */
export async function saveVote(
  userId: string,
  topicId: number,
  position: number,
) {
  await requireDb().transaction(async (tx) => {
    const [open] = await tx
      .select({ topicId: poll.topicId })
      .from(poll)
      .innerJoin(topic, eq(topic.id, poll.topicId))
      .innerJoin(
        pollOption,
        and(
          eq(pollOption.topicId, poll.topicId),
          eq(pollOption.position, position),
        ),
      )
      .where(
        and(
          eq(poll.topicId, topicId),
          isNull(poll.closedAt),
          eq(topic.isLocked, false),
          isNull(topic.removedAt),
        ),
      )
      .for("share", { of: poll });
    if (!open) throw new PostError("This poll is closed.");
    await tx
      .insert(pollVote)
      .values({ topicId, userId, position })
      .onConflictDoUpdate({
        target: [pollVote.topicId, pollVote.userId],
        set: { position },
      });
  });
}

/** For whoever started the topic, or for a moderator. */
export async function renameTopic(
  userId: string,
  topicId: number,
  title: string,
  isStaff: boolean,
) {
  await requireDb().transaction(async (tx) => {
    const openingId = await lockOpening(tx, topicId);
    if (openingId && !isStaff) await keepEditedPost(tx, userId, openingId);
    const renamed = await tx
      .update(topic)
      .set({ title })
      .where(
        isStaff
          ? and(eq(topic.id, topicId), isNull(topic.removedAt))
          : and(isOwnTopic(userId, topicId), eq(topic.isLocked, false)),
      )
      .returning({ id: topic.id });
    if (renamed.length === 0) {
      throw new PostError("This title can't be changed any more.");
    }
    if (!isStaff) await markEdited(tx, topicId);
  });
}

/** Closes or reopens a poll, for whoever started its topic. */
export async function setPollClosed(
  userId: string,
  topicId: number,
  isClosed: boolean,
) {
  const db = requireDb();
  await db
    .update(poll)
    .set({ closedAt: isClosed ? new Date() : null })
    .where(
      and(
        eq(poll.topicId, topicId),
        exists(
          db
            .select({ id: topic.id })
            .from(topic)
            .where(isOwnTopic(userId, topicId)),
        ),
      ),
    );
}

// Moderation --------------------------------------------------------------

/**
 * Keeps one person from flooding the moderators. Reports of posts and reviews
 * count together, also once they're settled or gone.
 */
export async function checkReportPace(tx: Tx, reporterId: string) {
  await lockUser(tx, reporterId);
  const dayAgo = new Date(Date.now() - 24 * 60 * 60_000);
  await tx
    .delete(reportLog)
    .where(
      and(eq(reportLog.userId, reporterId), lt(reportLog.createdAt, dayAgo)),
    );
  const sent = await tx.$count(reportLog, eq(reportLog.userId, reporterId));
  if (sent >= REPORTS_PER_DAY) {
    throw new PostError(
      `You can send ${REPORTS_PER_DAY} reports a day. Try again tomorrow.`,
    );
  }
}

/** Counts a report towards the limit. */
export const logReport = (tx: Tx, reporterId: string) =>
  tx.insert(reportLog).values({ userId: reporterId });

/** Does nothing if the post is gone or is the reporter's own. */
export async function reportPost(
  reporterId: string,
  postId: number,
  reason: ReportReason,
) {
  await requireDb().transaction(async (tx) => {
    // Its writer can't change or delete it until this is done.
    const [target] = await tx
      .select({ createdAt: post.createdAt, editedAt: post.editedAt })
      .from(post)
      .where(
        and(
          eq(post.id, postId),
          isNull(post.removedAt),
          ne(post.userId, reporterId),
        ),
      )
      .for("key share");
    if (!target) return;
    await checkReportPace(tx, reporterId);
    const saved = await tx
      .insert(postReport)
      .values({ reporterId, postId, reason, createdAt: new Date() })
      .onConflictDoUpdate({
        target: [postReport.postId, postReport.reporterId],
        set: { reason, createdAt: new Date(), resolvedAt: null },
        // Only once more for each version of the post.
        setWhere: lt(
          sql`coalesce(${postReport.resolvedAt}, ${postReport.createdAt})`,
          target.editedAt ?? target.createdAt,
        ),
      })
      .returning({ postId: postReport.postId });
    if (saved.length > 0) await logReport(tx, reporterId);
  });
}

/** How many posts wait for a moderator's decision. */
export async function countReportedPosts(): Promise<number> {
  const [row] = await requireDb()
    .select({ count: countDistinct(postReport.postId) })
    .from(postReport)
    .innerJoin(post, eq(post.id, postReport.postId))
    .where(and(isNull(postReport.resolvedAt), isNull(post.removedAt)));
  return row.count;
}

export type ModeratedPost = Pick<
  Post,
  "id" | "userId" | "author" | "body" | "images" | "isOpening" | "createdAt"
> & {
  topicTitle: string;
  reasons: { reason: ReportReason; count: number }[];
};

/** Posts with open reports, longest waiting first, or the latest removed. */
export async function getModeratedPosts(
  which: "reported" | "removed",
  limit: number,
): Promise<ModeratedPost[]> {
  const db = requireDb();
  const waiting = db
    .select({
      postId: postReport.postId,
      since: min(postReport.createdAt).as("since"),
    })
    .from(postReport)
    .where(isNull(postReport.resolvedAt))
    .groupBy(postReport.postId)
    .as("waiting");
  const rows = await db
    .select({
      id: post.id,
      userId: post.userId,
      body: post.body,
      isOpening: post.isOpening,
      createdAt: post.createdAt,
      topicTitle: topic.title,
      ...AUTHOR_FIELDS,
    })
    .from(post)
    .innerJoin(topic, eq(topic.id, post.topicId))
    .innerJoin(user, eq(user.id, post.userId))
    .leftJoin(profile, eq(profile.userId, post.userId))
    .leftJoin(waiting, eq(waiting.postId, post.id))
    .where(
      which === "reported"
        ? and(isNotNull(waiting.postId), isNull(post.removedAt))
        : isNotNull(post.removedAt),
    )
    .orderBy(which === "reported" ? waiting.since : desc(post.removedAt))
    .limit(limit);
  if (rows.length === 0) return [];
  const ids = rows.map((row) => row.id);
  const [images, reasons] = await Promise.all([
    getImages(ids),
    db
      .select({
        postId: postReport.postId,
        reason: postReport.reason,
        count: count(),
      })
      .from(postReport)
      .where(
        and(inArray(postReport.postId, ids), isNull(postReport.resolvedAt)),
      )
      .groupBy(postReport.postId, postReport.reason)
      .orderBy(postReport.reason),
  ]);
  return rows.map(({ handle, name, picture, loginImage, ...row }) => ({
    ...row,
    author: toAuthor({ handle, name, picture, loginImage }),
    images: images.get(row.id) ?? [],
    reasons: reasons.filter(({ postId }) => postId === row.id),
  }));
}

/**
 * Settles a post's open reports. Removing an opening post removes its topic.
 * Callers check for a moderator first.
 */
export async function decidePost(
  postId: number,
  decision: "keep" | "remove" | "restore",
) {
  await requireDb().transaction(async (tx) => {
    if (decision !== "keep") {
      const removedAt = decision === "remove" ? new Date() : null;
      const [changed] = await tx
        .update(post)
        .set({ removedAt })
        .where(eq(post.id, postId))
        .returning({ topicId: post.topicId, isOpening: post.isOpening });
      if (changed?.isOpening) {
        await tx
          .update(topic)
          .set({ removedAt })
          .where(eq(topic.id, changed.topicId));
      }
      if (changed) await refreshLastPost(tx, changed.topicId);
    }
    await tx
      .update(postReport)
      .set({ resolvedAt: new Date() })
      .where(and(eq(postReport.postId, postId), isNull(postReport.resolvedAt)));
  });
}

/**
 * Topics whose starter deleted their account have no opening post left, so
 * moderators remove these themselves.
 */
export async function setTopicRemoved(topicId: number, isRemoved: boolean) {
  await requireDb()
    .update(topic)
    .set({ removedAt: isRemoved ? new Date() : null })
    .where(and(eq(topic.id, topicId), isNull(topic.userId)));
}

export async function getRemovedTopics(limit: number) {
  return requireDb()
    .select({ id: topic.id, title: topic.title })
    .from(topic)
    .where(and(isNotNull(topic.removedAt), isNull(topic.userId)))
    .orderBy(desc(topic.removedAt))
    .limit(limit);
}

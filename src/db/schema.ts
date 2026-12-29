import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  customType,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { LIST_STATUSES } from "../lib/list";
import type { LogResult } from "../lib/gifts";
import { RARITIES } from "../lib/loot";
import { REPORT_REASONS, type ReportReason } from "../lib/review";
import { MEDIA_KINDS, type Title } from "../lib/types";

// The first four tables follow Better Auth's core schema. Property names must match its
// field names; after upgrading Better Auth, check them against its docs.

const timestamptz = (name: string) => timestamp(name, { withTimezone: true });

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: timestamptz("created_at").notNull().defaultNow(),
  updatedAt: timestamptz("updated_at").notNull().defaultNow(),
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    token: text("token").notNull().unique(),
    expiresAt: timestamptz("expires_at").notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
    updatedAt: timestamptz("updated_at").notNull().defaultNow(),
  },
  (table) => [index("session_user_id_idx").on(table.userId)],
);

/** A Discord or Google login attached to a user. */
export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    providerId: text("provider_id").notNull(),
    accountId: text("account_id").notNull(),
    // Required by Better Auth, but always empty: see databaseHooks in lib/auth.
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamptz("access_token_expires_at"),
    refreshTokenExpiresAt: timestamptz("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
    updatedAt: timestamptz("updated_at").notNull().defaultNow(),
  },
  (table) => [
    index("account_user_id_idx").on(table.userId),
    uniqueIndex("account_provider_idx").on(table.providerId, table.accountId),
  ],
);

/**
 * Logins someone took off their account, scrambled: see loginKey in
 * lib/ban-data.ts. For bans, and for what's kept when a reported person leaves,
 * so that taking off a login first doesn't get them out of a ban.
 */
export const pastLogin = pgTable(
  "past_login",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    login: text("login").notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.login] })],
);

/** Short-lived OAuth state. */
export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamptz("expires_at").notNull(),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
    updatedAt: timestamptz("updated_at").notNull().defaultNow(),
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)],
);

export const listStatus = pgEnum("list_status", LIST_STATUSES);

export const mediaKind = pgEnum("media_kind", MEDIA_KINDS);

/**
 * One anime or manga on someone's list. Only the AniList id is stored; titles and covers
 * are fetched when shown, because AniList forbids copying its catalogue.
 */
export const listEntry = pgTable(
  "list_entry",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** AniList numbers anime and manga together, so an id is only ever one. */
    mediaId: integer("anime_id").notNull(),
    kind: mediaKind("kind").notNull().default("anime"),
    status: listStatus("status").notNull(),
    score: smallint("score"),
    /** Episodes watched or chapters read. */
    progress: integer("progress").notNull().default(0),
    /** Only on completed entries, and null when nobody knows. */
    finishedOn: date("finished_on"),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
    updatedAt: timestamptz("updated_at").notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.mediaId] }),
    index("list_entry_user_status_idx").on(
      table.userId,
      table.status,
      table.updatedAt,
    ),
    index("list_entry_anime_id_idx").on(table.mediaId),
    check("list_entry_score_check", sql`${table.score} between 1 and 10`),
    check("list_entry_progress_check", sql`${table.progress} >= 0`),
  ],
);

/** A day someone got cards on. The key allows only one daily box per day. */
export const lootBox = pgTable(
  "loot_box",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** In UTC, as YYYY-MM-DD. */
    day: date("day").notNull(),
    /** When they opened the daily box. Null if they only got gifts so far. */
    openedAt: timestamptz("opened_at").defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.day] })],
);

/** Boxes from the Anistub team, given with Shasho's /gift command. */
export const gift = pgTable(
  "gift",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    /** Who got it. */
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    amount: smallint("amount").notNull(),
    /** How many of the boxes they've opened. */
    opened: smallint("opened").notNull().default(0),
    note: text("note").notNull().default(""),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
  },
  (table) => [
    index("gift_user_idx").on(table.userId),
    check("gift_amount_check", sql`${table.amount} between 1 and 10`),
    check(
      "gift_opened_check",
      sql`${table.opened} between 0 and ${table.amount}`,
    ),
  ],
);

// Lowest first: Postgres sorts by this order. Add new values with care.
export const rarity = pgEnum("rarity", RARITIES);

/** A character from a box or a gift, with the rarity it had back then. */
export const lootCharacter = pgTable(
  "loot_character",
  {
    userId: text("user_id").notNull(),
    day: date("day").notNull(),
    slot: smallint("slot").notNull(),
    characterId: integer("character_id").notNull(),
    rarity: rarity("rarity").notNull(),
    /** 0 for the daily box, then 1, 2... for that day's trades and gifts. */
    trade: smallint("trade").notNull().default(0),
    /** The gift box it came from, if it did: which gift, and which box of it. */
    giftId: integer("gift_id").references(() => gift.id, {
      onDelete: "cascade",
    }),
    giftBox: smallint("gift_box"),
    /** Picked by an admin, so it says nothing about someone's luck. */
    isPicked: boolean("is_picked").notNull().default(false),
    /** Set once traded away. Kept, so the day's box still shows its cards. */
    tradedAt: timestamptz("traded_at"),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.day, table.slot] }),
    foreignKey({
      columns: [table.userId, table.day],
      foreignColumns: [lootBox.userId, lootBox.day],
    }).onDelete("cascade"),
    index("loot_character_gift_idx").on(table.giftId),
  ],
);

/** A public profile. People without a row have no public page. */
export const profile = pgTable("profile", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  /** Lowercase; the profile's address. */
  handle: text("handle").notNull().unique(),
  name: text("name").notNull(),
  bio: text("bio").notNull().default(""),
  /**
   * "initial", "login", "character:<id>", "character:<id>:<picture>" for one from
   * their gallery, or "upload:<id>": see lib/profile.ts.
   */
  picture: text("picture").notNull().default("initial"),
  /** Anime ids, best first. */
  favorites: integer("favorites").array().notNull().default([]),
  /** The same for the other kinds in FAVORITE_KINDS. Voice actors are staff. */
  favoriteManga: integer("favorite_manga").array().notNull().default([]),
  favoriteCharacters: integer("favorite_characters")
    .array()
    .notNull()
    .default([]),
  favoriteVoices: integer("favorite_voices").array().notNull().default([]),
  showList: boolean("show_list").notNull().default(true),
  showCollection: boolean("show_collection").notNull().default(true),
  createdAt: timestamptz("created_at").notNull().defaultNow(),
  updatedAt: timestamptz("updated_at").notNull().defaultNow(),
});

/** What someone wrote about an anime or manga. One each; shown with a profile. */
export const review = pgTable(
  "review",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    mediaId: integer("media_id").notNull(),
    kind: mediaKind("kind").notNull(),
    body: text("body").notNull(),
    hasSpoilers: boolean("has_spoilers").notNull().default(false),
    /** Set by a moderator. Kept hidden, so it can't be posted again. */
    removedAt: timestamptz("removed_at"),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
    updatedAt: timestamptz("updated_at").notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.mediaId] }),
    index("review_media_idx").on(table.mediaId, table.createdAt),
  ],
);

export const reportReason = pgEnum("report_reason", REPORT_REASONS);

/** Someone asking for a review to be looked at. One each per review. */
export const reviewReport = pgTable(
  "review_report",
  {
    reporterId: text("reporter_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** Who wrote the review. */
    userId: text("user_id").notNull(),
    mediaId: integer("media_id").notNull(),
    reason: reportReason("reason").notNull(),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
    /** Set once a moderator has decided. */
    resolvedAt: timestamptz("resolved_at"),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.mediaId, table.reporterId] }),
    foreignKey({
      columns: [table.userId, table.mediaId],
      foreignColumns: [review.userId, review.mediaId],
    }).onDelete("cascade"),
  ],
);

/**
 * People who can act on reports. Owners give the other roles at
 * /moderation/staff, and are only ever made by hand.
 */
export const moderator = pgTable("moderator", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  /** Changes their badge, and lifts the limits on gifts: see lib/gifts.ts. */
  isOwner: boolean("is_owner").notNull().default(false),
  /** Lets them give gifts, and changes their badge. */
  isAdmin: boolean("is_admin").notNull().default(false),
});

/** Who can't post for now. */
export const ban = pgTable("ban", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  /** Null once they delete their account; signing up again brings it back. */
  userId: text("user_id")
    .unique()
    .references(() => user.id, { onDelete: "set null" }),
  /** Their logins, scrambled: see loginKey in lib/ban-data.ts. */
  logins: text("logins").array().notNull(),
  reason: text("reason").notNull(),
  /** Null for good. */
  until: timestamptz("until"),
  /** For staff, who can't be banned. Only changes what it's called. */
  isMute: boolean("is_mute").notNull().default(false),
  createdAt: timestamptz("created_at").notNull().defaultNow(),
});

/** Someone who doesn't want anything to do with someone else. */
export const block = pgTable(
  "block",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    blockedId: text("blocked_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.blockedId] }),
    index("block_blocked_idx").on(table.blockedId),
    check("block_self_check", sql`${table.userId} <> ${table.blockedId}`),
  ],
);

/** Two friends, or a request that waits for an answer. One row per pair. */
export const friendship = pgTable(
  "friendship",
  {
    /** Who asked. */
    fromId: text("from_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    toId: text("to_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
    /** Null while it's still a request. */
    acceptedAt: timestamptz("accepted_at"),
    /**
     * When the request was seen by who got it or, once it's accepted, when
     * that was seen by who asked.
     */
    readAt: timestamptz("read_at"),
  },
  (table) => [
    primaryKey({ columns: [table.fromId, table.toId] }),
    index("friendship_to_idx").on(table.toId),
    uniqueIndex("friendship_pair_idx").on(
      sql`least(${table.fromId}, ${table.toId})`,
      sql`greatest(${table.fromId}, ${table.toId})`,
    ),
    check("friendship_self_check", sql`${table.fromId} <> ${table.toId}`),
  ],
);

/**
 * When people sent friend requests, for the limit on that. Taking one back or
 * declining it deletes the request itself. Rows only stay for a day or so.
 */
export const requestLog = pgTable(
  "request_log",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
  },
  (table) => [index("request_log_user_idx").on(table.userId, table.createdAt)],
);

/**
 * The private messages between two people, one row per pair. Deleting either
 * account deletes all of it: see "Messages" in README.md.
 */
export const conversation = pgTable(
  "conversation",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    /** Who wrote first. */
    fromId: text("from_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    toId: text("to_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** The newest message, to sort by. */
    lastMessageId: integer("last_message_id").notNull().default(0),
  },
  (table) => [
    index("conversation_from_idx").on(table.fromId),
    index("conversation_to_idx").on(table.toId),
    uniqueIndex("conversation_pair_idx").on(
      sql`least(${table.fromId}, ${table.toId})`,
      sql`greatest(${table.fromId}, ${table.toId})`,
    ),
    check("conversation_self_check", sql`${table.fromId} <> ${table.toId}`),
  ],
);

export const message = pgTable(
  "message",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    conversationId: integer("conversation_id")
      .notNull()
      .references(() => conversation.id, { onDelete: "cascade" }),
    /** Who wrote it. */
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** Plain text. */
    body: text("body").notNull(),
    /** Made up by the browser, so that trying again doesn't send it twice. */
    sendKey: text("send_key"),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
    /** Set by a moderator. */
    removedAt: timestamptz("removed_at"),
  },
  (table) => [
    index("message_conversation_idx").on(table.conversationId, table.id),
    index("message_user_idx").on(table.userId, table.createdAt),
    uniqueIndex("message_send_key_idx").on(table.userId, table.sendKey),
  ],
);

/** How far someone has read, and what the bell tells them. */
export const conversationMember = pgTable(
  "conversation_member",
  {
    conversationId: integer("conversation_id")
      .notNull()
      .references(() => conversation.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** The newest message they've had in front of them. */
    readId: integer("read_id").notNull().default(0),
    /** When the bell last told them about a message. Null if it never did. */
    notifiedAt: timestamptz("notified_at"),
    /** When they cleared that. */
    noticeReadAt: timestamptz("notice_read_at"),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.conversationId] }),
    index("conversation_member_conversation_idx").on(table.conversationId),
  ],
);

/** Lets moderators see that one message, and none of the others. */
export const messageReport = pgTable(
  "message_report",
  {
    messageId: integer("message_id")
      .notNull()
      .references(() => message.id, { onDelete: "cascade" }),
    reporterId: text("reporter_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    reason: reportReason("reason").notNull(),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
    /** Set once a moderator has decided. */
    resolvedAt: timestamptz("resolved_at"),
  },
  (table) => [
    primaryKey({ columns: [table.messageId, table.reporterId] }),
    index("message_report_reporter_idx").on(table.reporterId),
  ],
);

/**
 * Reported messages whose conversation went away with an account, kept until a
 * moderator has looked at them.
 */
export const keptMessage = pgTable(
  "kept_message",
  {
    /** The id it had in "message". */
    messageId: integer("message_id").primaryKey(),
    /** Who wrote it. Null if they're the one who's gone. */
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    /** Their name when the account went. Null without a public profile. */
    name: text("name"),
    /** Set once they're gone, for a ban: see loginKey in lib/ban-data.ts. */
    logins: text("logins").array().notNull().default([]),
    body: text("body").notNull(),
    reason: reportReason("reason").notNull(),
    createdAt: timestamptz("created_at").notNull(),
    reportedAt: timestamptz("reported_at").notNull(),
  },
  (table) => [index("kept_message_user_idx").on(table.userId)],
);

export const topic = pgTable(
  "topic",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    /** One of BOARDS in lib/forum.ts. */
    board: text("board").notNull(),
    title: text("title").notNull(),
    /** Who started it. Null once they delete their account; replies stay. */
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
    lastPostAt: timestamptz("last_post_at").notNull().defaultNow(),
    isPinned: boolean("is_pinned").notNull().default(false),
    isLocked: boolean("is_locked").notNull().default(false),
    /** Set along with its opening post's when a moderator removes that. */
    removedAt: timestamptz("removed_at"),
  },
  (table) => [
    index("topic_board_idx").on(table.board, table.lastPostAt),
    index("topic_last_post_idx").on(table.lastPostAt),
    index("topic_title_idx").using("gin", table.title.op("gin_trgm_ops")),
  ],
);

/** Topics about one episode, which the site opens itself. Nobody owns them. */
export const episodeTopic = pgTable(
  "episode_topic",
  {
    topicId: integer("topic_id")
      .primaryKey()
      .references(() => topic.id, { onDelete: "cascade" }),
    /** The anime's id on AniList. Covers are fetched when shown, see listEntry. */
    mediaId: integer("media_id").notNull(),
    episode: integer("episode").notNull(),
  },
  (table) => [
    uniqueIndex("episode_topic_episode_idx").on(table.mediaId, table.episode),
  ],
);

/** How people liked an episode, from 1 to 5. */
export const episodeRating = pgTable(
  "episode_rating",
  {
    topicId: integer("topic_id")
      .notNull()
      .references(() => episodeTopic.topicId, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    score: smallint("score").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.topicId, table.userId] }),
    check("episode_rating_score_check", sql`${table.score} between 1 and 5`),
  ],
);

export const post = pgTable(
  "post",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    topicId: integer("topic_id")
      .notNull()
      .references(() => topic.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** Plain text with the marks in lib/post-text.ts. */
    body: text("body").notNull(),
    /** The post that started the topic. */
    isOpening: boolean("is_opening").notNull().default(false),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
    editedAt: timestamptz("edited_at"),
    /** Set by a moderator. */
    removedAt: timestamptz("removed_at"),
  },
  (table) => [
    index("post_topic_idx").on(table.topicId, table.id),
    index("post_opening_idx")
      .on(table.createdAt)
      .where(sql`${table.isOpening}`),
    // For the search. Needs the pg_trgm extension.
    index("post_body_idx").using("gin", table.body.op("gin_trgm_ops")),
    index("post_user_idx").on(table.userId, table.createdAt),
  ],
);

/**
 * When people posted in the last hour, to slow down floods. Separate from the
 * posts, so deleting those doesn't make room for more.
 */
export const postLog = pgTable(
  "post_log",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    isTopic: boolean("is_topic").notNull(),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
  },
  (table) => [index("post_log_user_idx").on(table.userId, table.createdAt)],
);

/**
 * When someone reported something, for the limit on that. What they reported
 * can be deleted, along with the report. Rows only stay for a day or so.
 */
export const reportLog = pgTable(
  "report_log",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
  },
  (table) => [index("report_log_user_idx").on(table.userId, table.createdAt)],
);

export const postReport = pgTable(
  "post_report",
  {
    postId: integer("post_id")
      .notNull()
      .references(() => post.id, { onDelete: "cascade" }),
    reporterId: text("reporter_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    reason: reportReason("reason").notNull(),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
    /** Set once a moderator has decided. */
    resolvedAt: timestamptz("resolved_at"),
  },
  (table) => [primaryKey({ columns: [table.postId, table.reporterId] })],
);

/**
 * Tells someone about a reply: to their topic, or quoting them. New topics are
 * for everyone, so those only get a row once someone has read them.
 */
export const notification = pgTable(
  "notification",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** The reply, or the opening post of a topic they read. */
    postId: integer("post_id")
      .notNull()
      .references(() => post.id, { onDelete: "cascade" }),
    isQuote: boolean("is_quote").notNull(),
    readAt: timestamptz("read_at"),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.postId] }),
    index("notification_post_idx").on(table.postId),
  ],
);

/** Only "upcoming" is used: people don't hear about each new episode. */
export const airingNews = pgEnum("airing_news", ["episode", "upcoming"]);

/**
 * Tells someone that an anime they plan to watch is about to start. Rows only
 * stay for a while.
 */
export const airingNotification = pgTable(
  "airing_notification",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** The anime's id on AniList. */
    mediaId: integer("media_id").notNull(),
    episode: integer("episode").notNull(),
    news: airingNews("news").notNull(),
    /** Kept like a topic's title, so that the bell doesn't need AniList. */
    title: text("title").notNull(),
    airsAt: timestamptz("airs_at").notNull(),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
    readAt: timestamptz("read_at"),
  },
  (table) => [
    primaryKey({
      columns: [table.userId, table.mediaId, table.episode, table.news],
    }),
    index("airing_notification_created_idx").on(table.createdAt),
  ],
);

/**
 * What someone wants to hear about. People without a row hear about everything.
 * A new kind of notification needs a column here and a line in SWITCHES.
 */
export const notificationSettings = pgTable("notification_settings", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  /** Not used, like "episode" above. */
  episodes: boolean("episodes").notNull().default(true),
  upcoming: boolean("upcoming").notNull().default(true),
  replies: boolean("replies").notNull().default(true),
  topics: boolean("topics").notNull().default(true),
  /** They've seen every new topic up to this opening post. */
  topicsSeenId: integer("topics_seen_id").notNull().default(0),
  friends: boolean("friends").notNull().default(true),
  messages: boolean("messages").notNull().default(true),
});

/** A topic's poll. One each. */
export const poll = pgTable("poll", {
  topicId: integer("topic_id")
    .primaryKey()
    .references(() => topic.id, { onDelete: "cascade" }),
  question: text("question").notNull(),
  closedAt: timestamptz("closed_at"),
});

export const pollOption = pgTable(
  "poll_option",
  {
    topicId: integer("topic_id")
      .notNull()
      .references(() => poll.topicId, { onDelete: "cascade" }),
    position: smallint("position").notNull(),
    text: text("text").notNull(),
  },
  (table) => [primaryKey({ columns: [table.topicId, table.position] })],
);

/** One vote per person per poll. */
export const pollVote = pgTable(
  "poll_vote",
  {
    topicId: integer("topic_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    position: smallint("position").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.topicId, table.userId] }),
    foreignKey({
      columns: [table.topicId, table.position],
      foreignColumns: [pollOption.topicId, pollOption.position],
    }).onDelete("cascade"),
  ],
);

const bytea = customType<{ data: Buffer }>({ dataType: () => "bytea" });

/** An uploaded picture. */
export const image = pgTable(
  "image",
  {
    /** Random, so nobody can find pictures by guessing. */
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** Null until the post it was uploaded for is sent. */
    postId: integer("post_id").references(() => post.id, {
      onDelete: "cascade",
    }),
    position: smallint("position").notNull().default(0),
    type: text("type").notNull(),
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    size: integer("size").notNull(),
    data: bytea("data").notNull(),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
  },
  (table) => [
    index("image_post_idx").on(table.postId),
    index("image_user_idx").on(table.userId, table.createdAt),
  ],
);

/**
 * The picture someone uploaded for their profile. It only exists while the
 * profile uses it: see lib/picture-data.ts.
 */
export const profilePicture = pgTable("profile_picture", {
  userId: text("user_id")
    .primaryKey()
    .references(() => profile.userId, { onDelete: "cascade" }),
  /** Random, and new for every upload, as it's part of the address. */
  id: text("id").notNull().unique(),
  type: text("type").notNull(),
  size: integer("size").notNull(),
  data: bytea("data").notNull(),
  createdAt: timestamptz("created_at").notNull().defaultNow(),
});

/** Who may upload pictures, apart from owners, who always can. */
export const uploader = pgTable("uploader", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  createdAt: timestamptz("created_at").notNull().defaultNow(),
});

/** More pictures of a character than AniList's: see lib/gallery-data.ts. */
export const characterPicture = pgTable(
  "character_picture",
  {
    /** Random, as it's part of the address. */
    id: text("id").primaryKey(),
    /** On AniList. */
    characterId: integer("character_id").notNull(),
    type: text("type").notNull(),
    size: integer("size").notNull(),
    data: bytea("data").notNull(),
    /** The picture stays without them. */
    addedBy: text("added_by").references(() => user.id, {
      onDelete: "set null",
    }),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
  },
  (table) => [
    index("character_picture_character_idx").on(
      table.characterId,
      table.createdAt,
    ),
    index("character_picture_added_by_idx").on(table.addedBy),
  ],
);

/** When people had a recap drawn, for the limit on that. Kept for a day or so. */
export const recapLog = pgTable(
  "recap_log",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
  },
  (table) => [index("recap_log_user_idx").on(table.userId, table.createdAt)],
);

/** When people uploaded pictures, for the limit on that. Kept for a day or so. */
export const uploadLog = pgTable(
  "upload_log",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** For a character's gallery, which has a limit of its own. */
    isGallery: boolean("is_gallery").notNull().default(false),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
  },
  (table) => [index("upload_log_user_idx").on(table.userId, table.createdAt)],
);

/**
 * A forum post or a review as it was before its writer changed or deleted it
 * while a report was open. Kept until a moderator is done with it.
 */
export const keptPost = pgTable(
  "kept_post",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    /** Null once the writer deleted their account. */
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    /** Their name when the account went. Null without a public profile. */
    name: text("name"),
    /** Set when the account goes, for a ban: see loginKey in lib/ban-data.ts. */
    logins: text("logins").array().notNull().default([]),
    /** Made before an edit, so the post itself may still be there. */
    isEdit: boolean("is_edit").notNull(),
    /** For a forum post. */
    topicTitle: text("topic_title"),
    isOpening: boolean("is_opening").notNull().default(false),
    /** The question of an opening post's poll, then its options. */
    poll: text("poll").array().notNull().default([]),
    /** How many it had. There may not have been room to keep them. */
    pictures: smallint("pictures").notNull().default(0),
    /** For a review. */
    kind: mediaKind("kind"),
    mediaId: integer("media_id"),
    body: text("body").notNull(),
    /** One for each open report. */
    reasons: text("reasons").array().$type<ReportReason[]>().notNull(),
    reportedAt: timestamptz("reported_at").notNull(),
  },
  (table) => [index("kept_post_user_idx").on(table.userId)],
);

/**
 * The pictures of a kept post, with the ids they had in "image". The same one
 * can be in two copies of a post.
 */
export const keptImage = pgTable(
  "kept_image",
  {
    id: text("id").notNull(),
    keptPostId: integer("kept_post_id")
      .notNull()
      .references(() => keptPost.id, { onDelete: "cascade" }),
    position: smallint("position").notNull(),
    type: text("type").notNull(),
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    size: integer("size").notNull(),
    data: bytea("data").notNull(),
    createdAt: timestamptz("created_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.keptPostId, table.id] }),
    index("kept_image_id_idx").on(table.id),
  ],
);

/** Where Shasho announces new episodes: one channel in each Discord server. */
export const episodeChannel = pgTable("episode_channel", {
  guildId: text("guild_id").primaryKey(),
  channelId: text("channel_id").notNull(),
  /** Who gets notified. */
  roleId: text("role_id").notNull(),
  /** Episodes from before this aren't announced. */
  since: timestamptz("since").notNull().defaultNow(),
});

/** What was announced already. Rows only stay for a while. */
export const announcedEpisode = pgTable(
  "announced_episode",
  {
    guildId: text("guild_id")
      .notNull()
      .references(() => episodeChannel.guildId, { onDelete: "cascade" }),
    /** The anime's id on AniList. */
    mediaId: integer("media_id").notNull(),
    episode: integer("episode").notNull(),
    announcedAt: timestamptz("announced_at").notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.guildId, table.mediaId, table.episode] }),
  ],
);

/**
 * What people did with Shasho's commands for running the server, also when it
 * was refused. Nothing on the site or in Discord changes or deletes these rows,
 * and they outlast the accounts in them; cleanUp() deletes them after a year.
 */
export const botLog = pgTable(
  "bot_log",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    /** From Discord. Unique, so that nothing is ever done twice. */
    interactionId: text("interaction_id").notNull().unique(),
    guildId: text("guild_id").notNull(),
    channelId: text("channel_id"),
    /** Like "gift boxes". */
    command: text("command").notNull(),
    result: text("result").$type<LogResult>().notNull(),
    /** Who used it: on Discord, and here if they have an account. */
    actorDiscordId: text("actor_discord_id").notNull(),
    actorUserId: text("actor_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    /** Who the gift was for. */
    receiverDiscordId: text("receiver_discord_id"),
    receiverUserId: text("receiver_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    /** How many boxes or cards. */
    amount: smallint("amount"),
    /** Not a real reference, as the gift goes away with the account. */
    giftId: integer("gift_id"),
    characterId: integer("character_id"),
    /** Their name, or what was typed while no card was given. */
    character: text("character"),
    rarity: rarity("rarity"),
    note: text("note").notNull().default(""),
    /** For a card: when it was given, not when it was looked up. */
    createdAt: timestamptz("created_at").notNull().defaultNow(),
  },
  (table) => [
    index("bot_log_created_idx").on(table.createdAt),
    index("bot_log_actor_idx").on(table.actorUserId, table.createdAt),
    index("bot_log_receiver_idx").on(table.receiverUserId),
  ],
);

/**
 * Whose portrait is in the home page logo each month. Kept, because what's most
 * popular changes all the time.
 */
export const monthlyPortrait = pgTable("monthly_portrait", {
  /** Such as "2026-12", in UTC. */
  month: text("month").primaryKey(),
  animeId: integer("anime_id").notNull(),
  animeTitle: jsonb("anime_title").$type<Title>().notNull(),
  name: text("name").notNull(),
  image: text("image").notNull(),
});

import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { LIST_STATUSES } from "../lib/list";
import { RARITIES } from "../lib/loot";
import { REPORT_REASONS } from "../lib/review";
import { MEDIA_KINDS } from "../lib/types";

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

/** One daily box someone has opened. The key allows only one per day. */
export const lootBox = pgTable(
  "loot_box",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** In UTC, as YYYY-MM-DD. */
    day: date("day").notNull(),
    openedAt: timestamptz("opened_at").notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.day] })],
);

// Lowest first: Postgres sorts by this order. Add new values with care.
export const rarity = pgEnum("rarity", RARITIES);

/** A character from a box, with the rarity it had when it was pulled. */
export const lootCharacter = pgTable(
  "loot_character",
  {
    userId: text("user_id").notNull(),
    day: date("day").notNull(),
    slot: smallint("slot").notNull(),
    characterId: integer("character_id").notNull(),
    rarity: rarity("rarity").notNull(),
    /** 0 for the daily box, then 1, 2... for that day's trade-in boxes. */
    trade: smallint("trade").notNull().default(0),
    /** Set once traded away. Kept, so the day's box still shows its cards. */
    tradedAt: timestamptz("traded_at"),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.day, table.slot] }),
    foreignKey({
      columns: [table.userId, table.day],
      foreignColumns: [lootBox.userId, lootBox.day],
    }).onDelete("cascade"),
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
  /** "initial", "login" or "character:<id>": see lib/profile.ts. */
  picture: text("picture").notNull().default("initial"),
  /** Anime ids, best first. */
  favorites: integer("favorites").array().notNull().default([]),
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

/** People who can act on reports. Rows are only ever added by hand. */
export const moderator = pgTable("moderator", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
});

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

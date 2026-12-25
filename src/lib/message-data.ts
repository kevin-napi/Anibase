import "server-only";
import {
  and,
  count,
  countDistinct,
  desc,
  eq,
  exists,
  gt,
  inArray,
  isNotNull,
  isNull,
  lt,
  min,
  ne,
  not,
  or,
  sql,
} from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDb } from "@/db";
import {
  block,
  conversation,
  conversationMember,
  keptMessage,
  message,
  messageReport,
  notificationSettings,
  profile,
  user,
} from "@/db/schema";
import { banMessage, type Ban, type CurrentBan } from "./ban";
import { banLeaver, getBan, getEveryLogin, getLoginsBan } from "./ban-data";
import { NO_PROFILE } from "./forum";
import {
  AUTHOR_FIELDS,
  checkReportPace,
  logReport,
  lockUser,
  PostError,
  toAuthor,
  type Author,
} from "./forum-data";
import { areFriends, lockPair, type Tx } from "./friend-data";
import {
  CONVERSATIONS_PER_PAGE,
  MAX_MESSAGES_PER_10_MINUTES,
  MESSAGES_PER_PAGE,
  type Message,
  type MessagePage,
} from "./messages";
import type { MessageNotice } from "./notifications";
import type { ReportReason } from "./review";

// Everything here finds a conversation by the two people in it. Callers must
// pass the id of the signed-in user as the first, never one from the browser;
// that way nobody can reach a conversation they aren't part of.

function requireDb() {
  const db = getDb();
  if (!db) throw new Error("DATABASE_URL is not set");
  return db;
}

type Db = ReturnType<typeof requireDb>;

/** Written so that it uses the index on pairs. */
const isBetween = (a: string, b: string) =>
  and(
    eq(
      sql`least(${conversation.fromId}, ${conversation.toId})`,
      sql`least(${a}::text, ${b}::text)`,
    ),
    eq(
      sql`greatest(${conversation.fromId}, ${conversation.toId})`,
      sql`greatest(${a}::text, ${b}::text)`,
    ),
  );

async function findConversation(
  db: Db | Tx,
  userId: string,
  otherId: string,
): Promise<number | null> {
  const [row] = await db
    .select({ id: conversation.id })
    .from(conversation)
    .where(isBetween(userId, otherId));
  return row?.id ?? null;
}

type MessageRow = typeof message.$inferSelect;

const toMessage = (row: MessageRow, userId: string): Message => ({
  id: row.id,
  isOwn: row.userId === userId,
  // What a moderator removed never leaves the server.
  body: row.removedAt ? null : row.body,
  at: row.createdAt,
});

/**
 * The latest messages between two people, or the ones before a message. Null
 * if they never wrote to each other.
 */
export async function getMessages(
  userId: string,
  otherId: string,
  before?: number,
): Promise<MessagePage | null> {
  const db = requireDb();
  const id = await findConversation(db, userId, otherId);
  if (id === null) return null;
  const rows = await db
    .select()
    .from(message)
    .where(
      and(
        eq(message.conversationId, id),
        before === undefined ? undefined : lt(message.id, before),
      ),
    )
    .orderBy(desc(message.id))
    .limit(MESSAGES_PER_PAGE + 1);
  return {
    messages: rows
      .slice(0, MESSAGES_PER_PAGE)
      .reverse()
      .map((row) => toMessage(row, userId)),
    hasOlder: rows.length > MESSAGES_PER_PAGE,
  };
}

async function refuseBanned(userId: string) {
  const ban = await getBan(userId);
  if (ban) throw new PostError(banMessage(ban));
}

/**
 * Slows down floods, over all conversations together. Callers hold the user's
 * lock.
 */
async function checkPace(tx: Tx, userId: string) {
  const recent = await tx.$count(
    message,
    and(
      eq(message.userId, userId),
      gt(message.createdAt, new Date(Date.now() - 10 * 60_000)),
    ),
  );
  if (recent >= MAX_MESSAGES_PER_10_MINUTES) {
    throw new PostError(
      "You're sending messages very fast. Try again in a few minutes.",
    );
  }
}

/** Only friends can write to each other. */
export async function insertMessage(
  userId: string,
  otherId: string,
  body: string,
  /** The same for every try at sending the same message. */
  sendKey?: string,
): Promise<Message> {
  await refuseBanned(userId);
  const hasProfile = await requireDb().$count(
    profile,
    eq(profile.userId, userId),
  );
  if (!hasProfile) {
    throw new PostError("Create your public profile first.");
  }
  return requireDb().transaction(async (tx) => {
    await lockPair(tx, userId, otherId);
    if (!(await areFriends(tx, userId, otherId))) {
      throw new PostError("You can only write to your friends.");
    }
    await lockUser(tx, userId);
    let id = await findConversation(tx, userId, otherId);
    if (id !== null && sendKey) {
      const [earlier] = await tx
        .select()
        .from(message)
        .where(
          and(
            eq(message.userId, userId),
            eq(message.sendKey, sendKey),
            eq(message.conversationId, id),
          ),
        );
      if (earlier) return toMessage(earlier, userId);
    }
    await checkPace(tx, userId);
    if (id === null) {
      [{ id }] = await tx
        .insert(conversation)
        .values({ fromId: userId, toId: otherId })
        .returning({ id: conversation.id });
      await tx.insert(conversationMember).values([
        { conversationId: id, userId },
        { conversationId: id, userId: otherId },
      ]);
    }
    const [sent] = await tx
      .insert(message)
      .values({
        conversationId: id,
        userId,
        body,
        sendKey,
        // Not when the transaction began, which can be before a wait.
        createdAt: new Date(),
      })
      .returning();
    await tx
      .update(conversation)
      .set({ lastMessageId: sent.id })
      .where(eq(conversation.id, id));
    const [settings] = await tx
      .select({ messages: notificationSettings.messages })
      .from(notificationSettings)
      .where(eq(notificationSettings.userId, otherId));
    if (settings?.messages !== false) {
      await tx
        .update(conversationMember)
        .set({ notifiedAt: sent.createdAt, noticeReadAt: null })
        .where(isMember(id, otherId));
    }
    return toMessage(sent, userId);
  });
}

const isMember = (conversationId: number, userId: string) =>
  and(
    eq(conversationMember.conversationId, conversationId),
    eq(conversationMember.userId, userId),
  );

/**
 * Marks a conversation as read up to a message, and clears its notification
 * unless something newer came in.
 */
export async function markMessagesRead(
  userId: string,
  otherId: string,
  upTo: number,
) {
  await requireDb().transaction(async (tx) => {
    const id = await findConversation(tx, userId, otherId);
    if (id === null) return;
    // Waits for a message that's being sent, so its notification stays.
    const [row] = await tx
      .select({ lastMessageId: conversation.lastMessageId })
      .from(conversation)
      .where(eq(conversation.id, id))
      .for("update");
    if (!row) return; // Deleted just now, along with an account.
    const { lastMessageId } = row;
    const readId = Math.min(upTo, lastMessageId);
    await tx
      .update(conversationMember)
      .set({
        readId: sql`greatest(${conversationMember.readId}, ${readId}::integer)`,
        ...(readId === lastMessageId && { noticeReadAt: new Date() }),
      })
      .where(isMember(id, userId));
  });
}

export type ConversationSummary = {
  /** Who it's with. */
  userId: string;
  author: Author;
  /** The newest message. */
  last: Message;
  unread: number;
  /** They blocked the other person. */
  isBlocked: boolean;
};

/** Someone's conversations, the one with the newest message first. */
export async function getConversations(
  userId: string,
  page: number,
): Promise<ConversationSummary[]> {
  const db = requireDb();
  const other = sql`case when ${conversation.fromId} = ${userId} then ${conversation.toId} else ${conversation.fromId} end`;
  const newer = alias(message, "newer");
  const unread = db
    .select({ count: count() })
    .from(newer)
    .where(
      and(
        eq(newer.conversationId, conversation.id),
        gt(newer.id, conversationMember.readId),
        ne(newer.userId, userId),
        isNull(newer.removedAt),
      ),
    );
  const rows = await db
    .select({
      userId: user.id,
      ...AUTHOR_FIELDS,
      last: message,
      unread: sql`(${unread})`.mapWith(Number),
      isBlocked: sql`${block.userId} is not null`.mapWith(Boolean),
    })
    .from(conversationMember)
    .innerJoin(
      conversation,
      eq(conversation.id, conversationMember.conversationId),
    )
    .innerJoin(message, eq(message.id, conversation.lastMessageId))
    .innerJoin(user, eq(user.id, other))
    .leftJoin(profile, eq(profile.userId, user.id))
    .leftJoin(
      block,
      and(eq(block.userId, userId), eq(block.blockedId, user.id)),
    )
    .where(eq(conversationMember.userId, userId))
    .orderBy(desc(conversation.lastMessageId))
    .limit(CONVERSATIONS_PER_PAGE)
    .offset((page - 1) * CONVERSATIONS_PER_PAGE);
  return rows.map(({ last, handle, name, picture, loginImage, ...row }) => ({
    ...row,
    author: toAuthor({ handle, name, picture, loginImage }),
    last: toMessage(last, userId),
    // Nothing from someone they blocked asks for attention.
    unread: row.isBlocked ? 0 : row.unread,
  }));
}

export async function countConversations(userId: string): Promise<number> {
  return requireDb().$count(
    conversationMember,
    eq(conversationMember.userId, userId),
  );
}

/** Who a conversation is with; null if there's no such account. */
export async function getCorrespondent(
  otherId: string,
): Promise<{ author: Author } | null> {
  const [row] = await requireDb()
    .select(AUTHOR_FIELDS)
    .from(user)
    .leftJoin(profile, eq(profile.userId, user.id))
    .where(eq(user.id, otherId));
  return row ? { author: toAuthor(row) } : null;
}

// For the bell --------------------------------------------------------------

/** Leaves out people they blocked. */
const isTheirNotice = (userId: string) =>
  and(
    eq(conversationMember.userId, userId),
    isNotNull(conversationMember.notifiedAt),
    sql`not exists (select 1 from ${block} where ${block.userId} = ${userId} and ${block.blockedId} in (${conversation.fromId}, ${conversation.toId}))`,
  );

export async function countMessageNotices(userId: string): Promise<number> {
  const [row] = await requireDb()
    .select({ count: count() })
    .from(conversationMember)
    .innerJoin(
      conversation,
      eq(conversation.id, conversationMember.conversationId),
    )
    .where(and(isTheirNotice(userId), isNull(conversationMember.noticeReadAt)));
  return row.count;
}

/** One line per conversation: unread ones first, then newest first. */
export async function getMessageNotices(
  userId: string,
  limit: number,
): Promise<MessageNotice[]> {
  const { notifiedAt, noticeReadAt } = conversationMember;
  const other = sql<string>`case when ${conversation.fromId} = ${userId} then ${conversation.toId} else ${conversation.fromId} end`;
  const rows = await requireDb()
    .select({ userId: other, name: profile.name, notifiedAt, noticeReadAt })
    .from(conversationMember)
    .innerJoin(
      conversation,
      eq(conversation.id, conversationMember.conversationId),
    )
    .leftJoin(profile, eq(profile.userId, other))
    .where(isTheirNotice(userId))
    .orderBy(sql`${noticeReadAt} is not null`, desc(notifiedAt))
    .limit(limit);
  return rows.map((row) => ({
    kind: "message",
    userId: row.userId,
    title: row.name ?? NO_PROFILE,
    isUnread: !row.noticeReadAt,
    at: row.notifiedAt!,
  }));
}

/** Clears the bell. The messages themselves stay unread. */
export async function clearMessageNotices(userId: string) {
  await requireDb()
    .update(conversationMember)
    .set({ noticeReadAt: new Date() })
    .where(
      and(
        eq(conversationMember.userId, userId),
        isNotNull(conversationMember.notifiedAt),
        isNull(conversationMember.noticeReadAt),
      ),
    );
}

// Reports -------------------------------------------------------------------

/**
 * Shows one message to the moderators. Only whoever got it can do that; for
 * anything else this does nothing. Messages can't be edited, so one that a
 * moderator has decided on doesn't come back.
 */
export async function reportMessage(
  reporterId: string,
  messageId: number,
  reason: ReportReason,
) {
  await refuseBanned(reporterId);
  const db = requireDb();
  const [target] = await db
    .select({ id: message.id })
    .from(message)
    .innerJoin(conversation, eq(conversation.id, message.conversationId))
    .where(
      and(
        eq(message.id, messageId),
        isNull(message.removedAt),
        ne(message.userId, reporterId),
        or(
          eq(conversation.fromId, reporterId),
          eq(conversation.toId, reporterId),
        ),
      ),
    );
  if (!target) return;
  await db.transaction(async (tx) => {
    await checkReportPace(tx, reporterId);
    const saved = await tx
      .insert(messageReport)
      .values({ reporterId, messageId, reason })
      .onConflictDoNothing()
      .returning({ messageId: messageReport.messageId });
    if (saved.length > 0) await logReport(tx, reporterId);
  });
}

/** How many messages wait for a moderator's decision. */
export async function countReportedMessages(): Promise<number> {
  const [[row], kept] = await Promise.all([
    requireDb()
      .select({ count: countDistinct(messageReport.messageId) })
      .from(messageReport)
      .innerJoin(message, eq(message.id, messageReport.messageId))
      .where(and(isNull(messageReport.resolvedAt), isNull(message.removedAt))),
    requireDb().$count(keptMessage, isGone()),
  ]);
  return row.count + kept;
}

export type ModeratedMessage = {
  id: number;
  userId: string;
  author: Author;
  body: string;
  createdAt: Date;
  reasons: { reason: ReportReason; count: number }[];
};

/**
 * Messages with open reports, longest waiting first, or the latest removed.
 * Callers check for a moderator first. These are the only messages moderators
 * get to see.
 */
export async function getModeratedMessages(
  which: "reported" | "removed",
  limit: number,
): Promise<ModeratedMessage[]> {
  const db = requireDb();
  const reports = db
    .select({
      messageId: messageReport.messageId,
      since: min(messageReport.createdAt).as("since"),
    })
    .from(messageReport)
    .where(which === "reported" ? isNull(messageReport.resolvedAt) : undefined)
    .groupBy(messageReport.messageId)
    .as("reports");
  const rows = await db
    .select({
      id: message.id,
      userId: message.userId,
      body: message.body,
      createdAt: message.createdAt,
      ...AUTHOR_FIELDS,
    })
    .from(message)
    .innerJoin(reports, eq(reports.messageId, message.id))
    .innerJoin(user, eq(user.id, message.userId))
    .leftJoin(profile, eq(profile.userId, message.userId))
    .where(
      which === "reported"
        ? isNull(message.removedAt)
        : isNotNull(message.removedAt),
    )
    .orderBy(which === "reported" ? reports.since : desc(message.removedAt))
    .limit(limit);
  if (rows.length === 0) return [];
  const reasons = await db
    .select({
      messageId: messageReport.messageId,
      reason: messageReport.reason,
      count: count(),
    })
    .from(messageReport)
    .where(
      and(
        inArray(
          messageReport.messageId,
          rows.map(({ id }) => id),
        ),
        isNull(messageReport.resolvedAt),
      ),
    )
    .groupBy(messageReport.messageId, messageReport.reason)
    .orderBy(messageReport.reason);
  return rows.map(({ handle, name, picture, loginImage, ...row }) => ({
    ...row,
    author: toAuthor({ handle, name, picture, loginImage }),
    reasons: reasons.filter(({ messageId }) => messageId === row.id),
  }));
}

/**
 * Called just before an account is deleted, which takes its conversations with
 * it. Keeps the messages in them that still wait for a moderator, whoever
 * wrote them, so that nobody can get out of a report that way.
 */
export async function keepReportedMessages(userId: string) {
  await requireDb().transaction(async (tx) => {
    const logins = await getEveryLogin(tx, userId);
    const rows = await tx
      .select({
        messageId: message.id,
        userId: message.userId,
        name: profile.name,
        body: message.body,
        reason: messageReport.reason,
        createdAt: message.createdAt,
        reportedAt: messageReport.createdAt,
      })
      .from(messageReport)
      .innerJoin(message, eq(message.id, messageReport.messageId))
      .innerJoin(conversation, eq(conversation.id, message.conversationId))
      .leftJoin(profile, eq(profile.userId, message.userId))
      .where(
        and(
          isNull(messageReport.resolvedAt),
          isNull(message.removedAt),
          or(eq(conversation.fromId, userId), eq(conversation.toId, userId)),
        ),
      );
    if (rows.length > 0) {
      await tx.insert(keptMessage).values(rows).onConflictDoNothing();
    }
    // Also for messages kept earlier, when the other person left.
    const [own] = await tx
      .select({ name: profile.name })
      .from(profile)
      .where(eq(profile.userId, userId));
    await tx
      .update(keptMessage)
      .set({ logins, name: own?.name ?? null })
      .where(eq(keptMessage.userId, userId));
  });
}

/** Not if the account couldn't be deleted after all. */
const isGone = () =>
  sql`not exists (select 1 from ${message} where ${message.id} = ${keptMessage.messageId})`;

export type KeptMessage = {
  id: number;
  /** Who wrote it. Null once they deleted their account. */
  userId: string | null;
  handle: string | null;
  name: string | null;
  body: string;
  reason: ReportReason;
};

const KEPT_FIELDS = {
  id: keptMessage.messageId,
  userId: keptMessage.userId,
  handle: profile.handle,
  name: sql<
    string | null
  >`case when ${keptMessage.userId} is null then ${keptMessage.name} else ${profile.name} end`,
  body: keptMessage.body,
  reason: keptMessage.reason,
};

/**
 * Reported messages whose conversation was deleted, longest waiting first.
 * Callers check for a moderator first.
 */
export async function getKeptMessages(limit: number): Promise<KeptMessage[]> {
  return requireDb()
    .select(KEPT_FIELDS)
    .from(keptMessage)
    .leftJoin(profile, eq(profile.userId, keptMessage.userId))
    .where(isGone())
    .orderBy(keptMessage.reportedAt)
    .limit(limit);
}

/** Callers check for a moderator first. */
export async function getKeptMessage(id: number): Promise<KeptMessage | null> {
  const [row] = await requireDb()
    .select(KEPT_FIELDS)
    .from(keptMessage)
    .leftJoin(profile, eq(profile.userId, keptMessage.userId))
    .where(and(eq(keptMessage.messageId, id), isGone()));
  return row ?? null;
}

async function getWriterLogins(id: number): Promise<string[] | null> {
  const [row] = await requireDb()
    .select({ logins: keptMessage.logins })
    .from(keptMessage)
    .where(
      and(eq(keptMessage.messageId, id), isNull(keptMessage.userId), isGone()),
    );
  return row?.logins ?? null;
}

/** Who wrote a message, or a kept one. Null if they're gone. */
export async function getMessageWriter(id: number): Promise<string | null> {
  const db = requireDb();
  const [[sent], [kept]] = await Promise.all([
    db
      .select({ userId: message.userId })
      .from(message)
      .where(eq(message.id, id)),
    db
      .select({ userId: keptMessage.userId })
      .from(keptMessage)
      .where(eq(keptMessage.messageId, id)),
  ]);
  return sent?.userId ?? kept?.userId ?? null;
}

/** The ban on whoever wrote a kept message and deleted their account. */
export async function getWriterBan(id: number): Promise<CurrentBan | null> {
  return getLoginsBan((await getWriterLogins(id)) ?? []);
}

/**
 * Bans whoever wrote a kept message and deleted their account. People who still
 * have theirs are banned the usual way. Callers check for a moderator first.
 */
export async function banWriter(id: number, ban: Ban) {
  const logins = await getWriterLogins(id);
  if (!logins) throw new PostError("That message isn't here anymore.");
  const error = await banLeaver(logins, ban);
  if (error) throw new PostError(error);
}

/**
 * Settles a message's open reports, and forgets it if it was only kept for
 * them. Does nothing to messages that nobody reported. Callers check for a
 * moderator first.
 */
export async function decideMessage(
  messageId: number,
  decision: "keep" | "remove" | "restore",
) {
  await requireDb().transaction(async (tx) => {
    await tx.delete(keptMessage).where(
      and(
        eq(keptMessage.messageId, messageId),
        // Someone may press "Remove it" on a page from before the account was
        // deleted. The copy is there so that they can still ban the writer.
        decision === "keep" ? undefined : not(isGone()),
      ),
    );
    if (decision !== "keep") {
      await tx
        .update(message)
        .set({ removedAt: decision === "remove" ? new Date() : null })
        .where(
          and(
            eq(message.id, messageId),
            exists(
              tx
                .select({ one: sql`1` })
                .from(messageReport)
                .where(eq(messageReport.messageId, message.id)),
            ),
          ),
        );
    }
    await tx
      .update(messageReport)
      .set({ resolvedAt: new Date() })
      .where(
        and(
          eq(messageReport.messageId, messageId),
          isNull(messageReport.resolvedAt),
        ),
      );
  });
}

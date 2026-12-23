import "server-only";
import { lt, sql } from "drizzle-orm";
import { getDb } from "@/db";
import {
  airingNotification,
  listEntry,
  notificationSettings,
} from "@/db/schema";
import { scheduleRange } from "./calendar";
import { displayTitle } from "./format";
import type { AiringNews } from "./notifications";
import type { Airing } from "./types";

// In seconds, like AniList's times.
const HOUR = 3600;
/** Later than this, an episode is no longer news. */
const MAX_AGE = 12 * HOUR;
/** How long before its first episode an anime is about to start. */
const HEADS_UP = 24 * HOUR;

type LoadSchedule = (from: number, to: number) => Promise<Airing[]>;
type Options = {
  /** The timetable that the calendar uses too. */
  getSchedule: LoadSchedule;
  /** The same, straight from AniList. */
  getFreshSchedule: LoadSchedule;
  now?: Date;
};

type News = {
  media_id: number;
  episode: number;
  news: AiringNews;
  title: string;
  airs_at: string;
};

/**
 * Tells people about new episodes of what they're watching, and about planned
 * anime that are about to start. Everyone hears about each only once, however
 * often this runs. Returns how many notifications it made.
 */
export async function notifyAirings({
  getSchedule,
  getFreshSchedule,
  now = new Date(),
}: Options): Promise<number> {
  await forgetOld(now);
  const { from, to } = scheduleRange(now);
  const airings = await getSchedule(from, to);
  await followPostponed(airings);
  if (!(await isNewToSomeone(findNews(airings, now)))) return 0;

  // That schedule can be an hour old, and an episode may have been postponed.
  const seconds = Math.floor(now.getTime() / 1000);
  const fresh = await getFreshSchedule(
    seconds - MAX_AGE,
    seconds + HEADS_UP + 1,
  );
  return insertNews(findNews(fresh, now));
}

function findNews(airings: Airing[], now: Date): News[] {
  const seconds = now.getTime() / 1000;
  return airings.flatMap(({ id, episode, title, airingAt }) => {
    const age = seconds - airingAt;
    const isOut = age >= 0 && age < MAX_AGE;
    const isSoon = episode === 1 && age < 0 && -age <= HEADS_UP;
    if (!isOut && !isSoon) return [];
    return {
      media_id: id,
      episode,
      news: isOut ? "episode" : "upcoming",
      title: displayTitle(title),
      airs_at: new Date(airingAt * 1000).toISOString(),
    };
  });
}

function requireDb() {
  const db = getDb();
  if (!db) throw new Error("DATABASE_URL is not set");
  return db;
}

const asTable = (news: News[]) => sql`
  jsonb_to_recordset(${JSON.stringify(news)}::jsonb) as fresh
    (media_id int, episode int, news airing_news, title text, airs_at timestamptz)`;

/** Everyone each piece of news is for, also if they were told already. */
const recipients = (news: News[]) => sql`
  select ${listEntry.userId} as user_id, fresh.*
  from ${asTable(news)}
  join ${listEntry} on ${listEntry.mediaId} = fresh.media_id
  left join ${notificationSettings}
    on ${notificationSettings.userId} = ${listEntry.userId}
  where ${listEntry.kind} = 'anime' and case fresh.news
    when 'episode' then ${listEntry.status} = 'watching'
      and ${listEntry.progress} < fresh.episode
      and coalesce(${notificationSettings.episodes}, true)
    else ${listEntry.status} = 'planning'
      and coalesce(${notificationSettings.upcoming}, true)
  end`;

async function isNewToSomeone(news: News[]): Promise<boolean> {
  if (news.length === 0) return false;
  const { rows } = await requireDb().execute(sql`
    select 1 from (${recipients(news)}) as wanted
    where not exists (
      select 1 from airing_notification as told
      where told.user_id = wanted.user_id
        and told.media_id = wanted.media_id
        and told.episode = wanted.episode
        and told.news = wanted.news
    )
    limit 1`);
  return rows.length > 0;
}

async function insertNews(news: News[]): Promise<number> {
  if (news.length === 0) return 0;
  const { rowCount } = await requireDb().execute(sql`
    insert into airing_notification
      (user_id, media_id, episode, news, title, airs_at)
    ${recipients(news)}
    on conflict do nothing`);
  return rowCount ?? 0;
}

/** Corrects when an anime starts for those who were told already. */
async function followPostponed(airings: Airing[]) {
  const starts = airings
    .filter(({ episode }) => episode === 1)
    .map(({ id, airingAt }) => ({
      media_id: id,
      airs_at: new Date(airingAt * 1000).toISOString(),
    }));
  if (starts.length === 0) return;
  await requireDb().execute(sql`
    update airing_notification as told set airs_at = fresh.airs_at
    from jsonb_to_recordset(${JSON.stringify(starts)}::jsonb) as fresh
      (media_id int, airs_at timestamptz)
    where told.news = 'upcoming' and told.media_id = fresh.media_id
      and told.airs_at <> fresh.airs_at`);
}

async function forgetOld(now: Date) {
  const monthAgo = new Date(now.getTime() - 30 * 24 * HOUR * 1000);
  await requireDb()
    .delete(airingNotification)
    .where(lt(airingNotification.createdAt, monthAgo));
}

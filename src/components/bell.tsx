"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { Notice } from "@/lib/notifications";
import { HeaderMenu } from "./header-menu";
import { NoticeList } from "./notice-list";

type News = {
  unread: number;
  /** Null if they couldn't be loaded. */
  notices: Notice[] | null;
};

const URL = "/api/notifications";

const CHANGED = "anistub:notices";

/** Has the bell look again, after something on the page cleared a notice. */
export const updateBell = () => window.dispatchEvent(new Event(CHANGED));

/** The bell in the header. Starts with the news the page came with. */
export function Bell({ news }: { news: News }) {
  const router = useRouter();
  // What came in since then. Newer news from the page replaces it.
  const [update, setUpdate] = useState({ since: news, news });
  const pageNews = useRef(news);
  // Goes up with everything newer, so that a late answer can't undo it.
  const turn = useRef(0);
  useEffect(() => {
    pageNews.current = news;
    turn.current++;
  }, [news]);
  const [openedAt, setOpenedAt] = useState(() => new Date());
  const { unread, notices } = update.since === news ? update.news : news;

  // The header stays while people browse, so its news gets old. This only
  // loads the news: refreshing the page could lose what someone is writing.
  async function load() {
    setOpenedAt(new Date());
    const mine = ++turn.current;
    try {
      const response = await fetch(URL);
      if (!response.ok) return;
      const latest: { unread: number; notices: Notice[] } =
        await response.json();
      if (mine !== turn.current) return;
      const dated = latest.notices.map((notice) => ({
        ...notice,
        at: new Date(notice.at),
      }));
      setUpdate({
        since: pageNews.current,
        news: { unread: latest.unread, notices: dated },
      });
    } catch {
      // Offline: what it had is still worth showing.
    }
  }

  const loadAgain = useEffectEvent(load);
  useEffect(() => {
    const listener = () => void loadAgain();
    window.addEventListener(CHANGED, listener);
    return () => window.removeEventListener(CHANGED, listener);
  }, []);

  async function markAllRead() {
    turn.current++;
    try {
      const response = await fetch(URL, { method: "POST" });
      if (!response.ok) return;
      await load();
      if (location.pathname === "/notifications") router.refresh();
    } catch {
      // Offline: they stay new.
    }
  }

  return (
    <HeaderMenu
      label={unread ? `Notifications, ${unread} unread` : "Notifications"}
      button={
        <>
          <svg viewBox="0 0 24 24" aria-hidden className="size-5 fill-current">
            <path d="M12 2a2 2 0 0 0-2 2v.3A7 7 0 0 0 5 11v5l-2 3h18l-2-3v-5a7 7 0 0 0-5-6.7V4a2 2 0 0 0-2-2zM9.5 20.5a2.5 2.5 0 0 0 5 0z" />
          </svg>
          {unread > 0 && (
            <span className="absolute -top-1 -right-1.5 grid h-4.5 min-w-4.5 place-items-center rounded-full border border-ink bg-sun px-1 text-xs leading-none font-bold text-ink">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </>
      }
      onOpen={load}
      className="grid size-8 place-items-center rounded-full bg-panel transition-transform hover:rotate-12"
    >
      <div className="w-88 max-w-full">
        <div className="flex items-baseline justify-between gap-3 px-2 pt-1 pb-2">
          <h2 className="font-display text-lg font-bold">Notifications</h2>
          {unread > 0 && (
            <button
              type="button"
              onClick={markAllRead}
              className="cursor-pointer text-sm underline hover:text-accent-ink"
            >
              Mark all as read
            </button>
          )}
        </div>
        {notices ? (
          <NoticeList notices={notices} now={openedAt} isSmall />
        ) : (
          <p className="px-2 py-3">We couldn&apos;t load these.</p>
        )}
        <Link
          href="/notifications"
          className="mt-1 block rounded-lg py-2.5 text-center text-sm font-semibold hover:bg-page"
        >
          See all
        </Link>
      </div>
    </HeaderMenu>
  );
}

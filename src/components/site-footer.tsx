import { Logo } from "./logo";
import { Town } from "./scenery";
import Link from "./quiet-link";

const GROUPS = [
  {
    name: "Browse",
    links: [
      { href: "/anime", label: "Anime" },
      { href: "/manga", label: "Manga" },
      { href: "/top", label: "Top 100" },
      { href: "/characters", label: "Characters" },
      { href: "/voice-actors", label: "Voice actors" },
      { href: "/companies", label: "Companies" },
    ],
  },
  {
    name: "What's on",
    links: [
      { href: "/calendar", label: "Calendar" },
      { href: "/upcoming", label: "Upcoming anime" },
      { href: "/lineup", label: "The lineup" },
      { href: "/box", label: "Daily box" },
    ],
  },
  {
    name: "Community",
    links: [
      { href: "/forum", label: "Forum" },
      { href: "/users", label: "Find people" },
      { href: "/forum/announcements", label: "Announcements" },
      { href: "/forum/feedback", label: "Site feedback" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="mt-20">
      <Town />
      <div className="bg-town text-white">
        <div className="mx-auto max-w-7xl px-4 pt-6 pb-10 sm:px-6">
          <div className="flex flex-col gap-10 md:flex-row md:justify-between">
            <div className="max-w-64">
              <Link
                href="/"
                className="inline-flex items-center gap-2 font-display text-2xl font-extrabold"
              >
                <Logo className="h-9 shrink-0" />
                Anistub
              </Link>
              <p className="mt-3">
                Keep your ticket stub for everything you watch and read.
              </p>
            </div>
            <nav
              aria-label="Footer"
              className="grid grid-cols-2 gap-x-10 gap-y-8 sm:grid-cols-3 lg:gap-x-20"
            >
              {GROUPS.map(({ name, links }) => (
                <div key={name}>
                  <h2 className="font-display text-lg font-bold">{name}</h2>
                  <ul className="mt-1">
                    {links.map(({ href, label }) => (
                      <li key={href}>
                        <Link
                          href={href}
                          className="inline-block py-1.5 decoration-2 underline-offset-4 hover:underline"
                        >
                          {label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </nav>
          </div>
          <div className="mt-10 flex flex-wrap justify-between gap-x-10 gap-y-3 border-t-2 border-dashed border-white/35 pt-5 text-sm">
            <p>
              Anime and manga data from{" "}
              <a
                className="underline hover:no-underline"
                href="https://anilist.co"
              >
                AniList
              </a>
              . Anistub isn&apos;t part of AniList.
            </p>
            <Link href="/privacy" className="underline hover:no-underline">
              Privacy and terms
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}

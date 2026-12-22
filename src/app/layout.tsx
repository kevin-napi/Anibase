import type { Metadata } from "next";
import { Logo } from "@/components/logo";
import { Bricolage_Grotesque, Figtree } from "next/font/google";
import Form from "next/form";
import Link from "next/link";
import { Suspense } from "react";
import { Town } from "@/components/scenery";
import { ThemeToggle } from "@/components/theme-toggle";
import { UserMenu } from "@/components/user-menu";
import { THEME_SCRIPT } from "@/lib/theme";
import "./globals.css";

const heading = Bricolage_Grotesque({
  variable: "--font-heading",
  subsets: ["latin"],
});
const body = Figtree({ variable: "--font-body", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Anibase", template: "%s | Anibase" },
  description: "See what's airing, what's trending and what's coming next.",
};

const NAV = [
  { href: "/search", label: "Anime" },
  { href: "/manga", label: "Manga" },
  { href: "/characters", label: "Characters" },
  { href: "/voice-actors", label: "Voices" },
  { href: "/calendar", label: "Calendar" },
  { href: "/forum", label: "Forum" },
];

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${heading.variable} ${body.variable} h-full antialiased`}
      suppressHydrationWarning // The script below may add data-theme.
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col font-sans">
        <header className="relative z-10 bg-sky text-fg">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-1.5 gap-y-3 px-4 py-4 sm:gap-x-6 sm:px-6 lg:gap-x-4 xl:gap-x-6">
            <Link
              href="/"
              className="flex items-center gap-1.5 font-display text-xl font-extrabold sm:gap-2 sm:text-2xl"
            >
              <Logo className="h-7 shrink-0 sm:h-9" />
              {/* There is no room for the name next to it on small phones. */}
              <span className="max-[390px]:sr-only">Anibase</span>
            </Link>
            <Form
              action="/search"
              role="search"
              className="order-last w-full sm:order-none sm:w-36 md:w-52 lg:w-36 xl:w-64"
            >
              <input
                type="search"
                name="q"
                maxLength={100}
                aria-label="Search anime"
                placeholder="Search anime"
                className="w-full rounded-md bg-panel px-3 py-2 text-fg placeholder:text-muted"
              />
            </Form>
            <nav className="order-last flex w-full flex-wrap justify-between gap-x-1.5 text-sm font-semibold sm:justify-start sm:gap-x-6 lg:order-none lg:ml-auto lg:w-auto lg:gap-x-4 xl:gap-x-6">
              {NAV.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="py-1 decoration-2 underline-offset-4 hover:underline"
                >
                  {item.label}
                </Link>
              ))}
            </nav>
            <div className="ml-auto flex h-9 min-w-9 items-center gap-2.5 sm:gap-3 lg:ml-0 lg:gap-4">
              <ThemeToggle />
              <Suspense>
                <UserMenu />
              </Suspense>
            </div>
          </div>
        </header>
        <main className="flex-1">{children}</main>
        <footer className="mt-20">
          <Town />
          <div className="bg-town text-white">
            <p className="mx-auto max-w-7xl px-4 pt-2 pb-8 text-sm sm:px-6">
              Anime data from{" "}
              <a
                className="underline hover:no-underline"
                href="https://anilist.co"
              >
                AniList
              </a>
              .
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}

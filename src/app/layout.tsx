import type { Metadata } from "next";
import { Lights } from "@/components/christmas";
import { Logo } from "@/components/logo";
import { Bricolage_Grotesque, Figtree } from "next/font/google";
import Link from "next/link";
import { Suspense } from "react";
import { HeaderSearch } from "@/components/header-search";
import { SiteFooter } from "@/components/site-footer";
import { ThemeToggle } from "@/components/theme-toggle";
import { UserMenu } from "@/components/user-menu";
import { HOLIDAY_SCRIPT } from "@/lib/holiday";
import { THEME_SCRIPT } from "@/lib/theme";
import { sharedAs } from "@/lib/share";
import "./globals.css";

const heading = Bricolage_Grotesque({
  variable: "--font-heading",
  subsets: ["latin"],
});
const body = Figtree({ variable: "--font-body", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Anistub", template: "%s | Anistub" },
  description: "See what's airing, what's trending and what's coming next.",
  // Pictures in shared links need a whole address. Without this, Next.js works
  // it out from the host.
  metadataBase: process.env.BETTER_AUTH_URL
    ? new URL(process.env.BETTER_AUTH_URL)
    : undefined,
  ...sharedAs(),
};

/** Characters and voice actors are in the search box, to keep this short. */
const NAV = [
  { href: "/anime", label: "Anime" },
  { href: "/manga", label: "Manga" },
  { href: "/calendar", label: "Calendar" },
  { href: "/forum", label: "Forum" },
];

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${heading.variable} ${body.variable} h-full antialiased`}
      suppressHydrationWarning // The script below may add data-theme and data-holiday.
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: THEME_SCRIPT + ";" + HOLIDAY_SCRIPT,
          }}
        />
      </head>
      <body className="flex min-h-full flex-col font-sans">
        <header className="relative z-10 bg-sky text-fg">
          <Lights />
          <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-1.5 gap-y-3 px-4 py-4 sm:gap-x-6 sm:px-6 lg:gap-x-4 xl:gap-x-6">
            <Link
              href="/"
              className="flex items-center gap-1.5 font-display text-xl font-extrabold sm:gap-2 sm:text-2xl"
            >
              <Logo className="h-7 shrink-0 sm:h-9" />
              {/* There is no room for the name next to it on small phones. */}
              <span className="max-[390px]:sr-only">Anistub</span>
            </Link>
            <HeaderSearch />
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
        <SiteFooter />
      </body>
    </html>
  );
}

import type { Metadata } from "next";
import { Bricolage_Grotesque, Figtree } from "next/font/google";
import Link from "next/link";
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
  { href: "/#trending", label: "Trending" },
  { href: "/#airing", label: "Airing" },
  { href: "/#upcoming", label: "Upcoming" },
];

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${heading.variable} ${body.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col font-sans">
        <header className="border-b border-line">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
            <Link href="/" className="font-display text-2xl font-extrabold">
              Anibase
            </Link>
            <nav className="flex gap-4 text-sm text-muted sm:gap-6">
              {NAV.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="py-1 hover:text-paper"
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>
        </header>
        <main className="flex-1">{children}</main>
        <footer className="mt-16 border-t border-line">
          <p className="mx-auto max-w-7xl px-4 py-6 text-sm text-muted sm:px-6">
            Anime data from{" "}
            <a className="underline hover:text-paper" href="https://anilist.co">
              AniList
            </a>
            .
          </p>
        </footer>
      </body>
    </html>
  );
}

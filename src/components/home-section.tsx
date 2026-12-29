import type { ReactNode } from "react";
import Link from "./quiet-link";

type Props = {
  title: string;
  /** Where to see more of the same. */
  href: string;
  more?: string;
  children: ReactNode;
};

/** A part of the home page. */
export function HomeSection({
  title,
  href,
  more = "See all",
  children,
}: Props) {
  return (
    <section>
      <div className="mb-5 flex flex-wrap items-baseline justify-between gap-x-6">
        <h2 className="font-display text-3xl font-extrabold">{title}</h2>
        <Link
          href={href}
          className="font-semibold underline hover:text-accent-ink"
        >
          {more}
        </Link>
      </div>
      {children}
    </section>
  );
}

export const NothingListed = () => (
  <p className="text-muted">Nothing listed yet.</p>
);

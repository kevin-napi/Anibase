import Link from "next/link";
import { EmptyStation } from "@/components/shasho";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-7xl px-4 pt-14 sm:px-6">
      <EmptyStation mood="worried">
        <h1 className="mt-6 font-display text-3xl font-extrabold text-balance">
          This isn&apos;t a stop on our line
        </h1>
        <p className="mt-2 text-balance text-muted">
          We couldn&apos;t find that page. It may have moved, or the address has
          a typo.
        </p>
        <Link
          href="/"
          className="mt-5 inline-block rounded-md bg-accent px-4 py-2 font-semibold text-ink hover:bg-fg hover:text-page"
        >
          Back to the home page
        </Link>
      </EmptyStation>
    </div>
  );
}

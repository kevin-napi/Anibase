import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-24 sm:px-6">
      <h1 className="font-display text-3xl font-bold">
        We couldn&apos;t find that page
      </h1>
      <Link
        href="/"
        className="mt-4 inline-block underline hover:text-accent-ink"
      >
        Back to the home page
      </Link>
    </div>
  );
}

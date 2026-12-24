/** Where a page would be, when something broke on the way. */
export function ErrorNotice({ retry }: { retry: () => void }) {
  return (
    <div className="mx-auto max-w-7xl px-4 py-24 sm:px-6">
      <h1 className="font-display text-3xl font-bold">
        This page didn&apos;t load
      </h1>
      <p className="mt-3 max-w-prose text-muted">
        Something went wrong on our side. Try again, and if that doesn&apos;t
        help, come back in a few minutes.
      </p>
      <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2">
        <button
          onClick={retry}
          className="rounded-md bg-accent px-4 py-2 font-semibold text-ink hover:bg-fg hover:text-page"
        >
          Try again
        </button>
        {/* Not a Link: this starts over, whatever broke. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/" className="underline hover:text-accent-ink">
          Back to the home page
        </a>
      </div>
    </div>
  );
}

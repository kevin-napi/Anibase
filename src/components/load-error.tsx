export function LoadError() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-24 sm:px-6">
      <h1 className="font-display text-3xl font-bold">
        Anime data isn&apos;t loading right now
      </h1>
      <p className="mt-3 text-muted">
        AniList, where our data comes from, didn&apos;t respond. Wait a minute,
        then reload the page.
      </p>
    </div>
  );
}

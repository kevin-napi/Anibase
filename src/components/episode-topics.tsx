import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import { getDb } from "@/db";
import { getEpisodeTopics } from "@/lib/forum-data";

const SHOWN = 12;

/** Links to the forum topics about an anime's latest episodes. */
export async function EpisodeTopics({ mediaId }: { mediaId: number }) {
  await connection();
  if (!getDb()) return null;
  const topics = await getEpisodeTopics(mediaId, SHOWN).catch((error) => {
    unstable_rethrow(error);
    console.error("Could not load episode topics", error);
    return [];
  });
  if (topics.length === 0) return null;
  return (
    <section className="mt-14">
      <h2 className="mb-5 font-display text-2xl font-bold">
        Talk about the episodes
      </h2>
      <ul className="flex flex-wrap gap-3">
        {topics.map(({ id, episode, posts }) => (
          <li key={id}>
            <Link
              href={`/forum/topic/${id}`}
              className="block rounded-lg bg-panel px-4 py-2.5 shadow-[0_3px_0_var(--color-line)] hover:text-accent-ink"
            >
              <span className="block font-semibold">Episode {episode}</span>
              <span className="text-sm text-muted">
                {posts} {posts === 1 ? "post" : "posts"}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

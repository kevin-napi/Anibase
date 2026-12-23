import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import { getDb } from "@/db";
import { accentStyle } from "@/lib/accent";
import { faceOf } from "@/lib/episodes";
import { getEpisodeTopics } from "@/lib/forum-data";
import { Emote } from "./emote";

const SHOWN = 12;

type Props = { mediaId: number; color: string | null };

/** How an anime's latest episodes were rated, with links to their topics. */
export async function EpisodeTopics({ mediaId, color }: Props) {
  await connection();
  if (!getDb()) return null;
  const topics = await getEpisodeTopics(mediaId, SHOWN).catch((error) => {
    unstable_rethrow(error);
    console.error("Could not load episode topics", error);
    return [];
  });
  if (topics.length === 0) return null;
  const rated = topics.flatMap(({ average }) => average ?? []);
  const best = rated.length > 1 ? Math.max(...rated) : null;

  return (
    <section style={accentStyle(color)} className="mt-14">
      <h2 className="mb-5 font-display text-2xl font-bold">
        Episodes, rated by you all
      </h2>
      <div className="rounded-lg bg-panel p-5 shadow-[0_3px_0_var(--color-line)] sm:p-6">
        <ol className="flex items-end gap-2.5 overflow-x-auto p-1">
          {topics.toReversed().map(({ id, episode, average, ratings }) => (
            <li key={id} className="max-w-20 min-w-11 flex-1">
              <Link
                href={`/forum/topic/${id}`}
                aria-label={`Episode ${episode}: ${average === null ? "not rated yet" : `${average.toFixed(1)} out of 5, ${ratings} ${ratings === 1 ? "rating" : "ratings"}`}`}
                className="group flex flex-col items-center text-center"
              >
                {average !== null && (
                  <Emote name={faceOf(average)} className="mb-1.5 size-7.5" />
                )}
                <span className="font-bold group-hover:text-accent-ink">
                  {average === null ? "–" : average.toFixed(1)}
                </span>
                <span
                  className={`mt-1.5 block w-full rounded-t-md group-hover:opacity-80 ${average === best ? "bg-sun" : "bg-accent"}`}
                  style={{ height: `${(average ?? 0) * 1.6}rem` }}
                />
                <span className="w-full border-t-2 border-line pt-2 text-sm">
                  {episode}
                </span>
              </Link>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-sm text-muted">
          Pick an episode to rate it or talk about it.
        </p>
      </div>
    </section>
  );
}

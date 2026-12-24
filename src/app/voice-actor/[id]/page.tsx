import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FavoritePanel, FavoriteSpace } from "@/components/favorite-panel";
import { LoadError } from "@/components/load-error";
import { PEOPLE_GRID, PersonCard } from "@/components/people-search";
import { PersonSkeleton, PersonTicket } from "@/components/person-ticket";
import { getVoiceActor } from "@/lib/anilist";
import { displayTitle, parseId, plainDescription } from "@/lib/format";
import type { VoiceActorDetail } from "@/lib/types";
import { sharedAs } from "@/lib/share";

type Props = PageProps<"/voice-actor/[id]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const id = parseId((await params).id);
  const actor = id && (await getVoiceActor(id).catch(() => null));
  if (!actor) return { title: "Voice actor" };
  return {
    title: actor.name,
    description: `The anime characters that ${actor.name} gives a voice.`,
    ...sharedAs(actor.image),
  };
}

export default function VoiceActorPage({ params }: Props) {
  return (
    <div className="mx-auto max-w-7xl px-4 pt-10 sm:px-6">
      <Suspense fallback={<PersonSkeleton />}>
        <VoiceActor params={params} />
      </Suspense>
    </div>
  );
}

async function VoiceActor({ params }: Pick<Props, "params">) {
  const id = parseId((await params).id);
  if (!id) notFound();

  let actor: VoiceActorDetail | null;
  try {
    actor = await getVoiceActor(id);
  } catch (error) {
    console.error(error);
    return <LoadError />;
  }
  if (!actor) notFound();

  return (
    <article>
      <PersonTicket person={actor} facts={[actor.language]}>
        {actor.isVoiceActor && (
          <div className="mt-auto pt-5">
            <Suspense fallback={<FavoriteSpace />}>
              <FavoritePanel kind="voices" id={id} name={actor.name} />
            </Suspense>
          </div>
        )}
      </PersonTicket>
      <p className="mt-8 max-w-prose leading-relaxed whitespace-pre-line">
        {plainDescription(actor.description) || "No biography yet."}
      </p>
      {actor.roles.length > 0 && (
        <section className="mt-14">
          <h2 className="mb-5 font-display text-2xl font-bold">
            Best-known roles
          </h2>
          <ul className={PEOPLE_GRID}>
            {actor.roles.map((role) => (
              <li key={role.id}>
                <PersonCard
                  person={role}
                  href={`/character/${role.id}`}
                  note={displayTitle(role.series)}
                />
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}

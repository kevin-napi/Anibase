import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AnimeCard, CARD_GRID } from "@/components/anime-card";
import { CharacterGallery } from "@/components/character-gallery";
import { FavoritePanel, FavoriteSpace } from "@/components/favorite-panel";
import { LoadError } from "@/components/load-error";
import { PEOPLE_GRID, PersonCard } from "@/components/people-search";
import { PersonSkeleton, PersonTicket } from "@/components/person-ticket";
import { getCharacter } from "@/lib/anilist";
import { humanize, parseId, plainDescription } from "@/lib/format";
import type { CharacterDetail } from "@/lib/types";
import { sharedAs } from "@/lib/share";

type Props = PageProps<"/character/[id]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const id = parseId((await params).id);
  const character = id && (await getCharacter(id).catch(() => null));
  if (!character) return { title: "Character" };
  return {
    title: character.name,
    description: plainDescription(character.description).slice(0, 160),
    ...sharedAs(character.image),
  };
}

export default function CharacterPage({ params }: Props) {
  return (
    <div className="mx-auto max-w-7xl px-4 pt-10 sm:px-6">
      <Suspense fallback={<PersonSkeleton />}>
        <Character params={params} />
      </Suspense>
    </div>
  );
}

async function Character({ params }: Pick<Props, "params">) {
  const id = parseId((await params).id);
  if (!id) notFound();

  let character: CharacterDetail | null;
  try {
    character = await getCharacter(id);
  } catch (error) {
    console.error(error);
    return <LoadError />;
  }
  if (!character) notFound();
  const { gender, age, otherNames, voiceActors, appearances } = character;

  return (
    <article>
      <PersonTicket person={character} facts={[gender, age && `age ${age}`]}>
        {otherNames.length > 0 && (
          <p className="mt-2 line-clamp-2 text-sm text-muted">
            Also known as {otherNames.slice(0, 4).join(", ")}
          </p>
        )}
        <div className="mt-auto pt-5">
          <Suspense fallback={<FavoriteSpace />}>
            <FavoritePanel kind="characters" id={id} name={character.name} />
          </Suspense>
        </div>
      </PersonTicket>
      <p className="mt-8 max-w-prose leading-relaxed whitespace-pre-line">
        {plainDescription(character.description) || "No description yet."}
      </p>

      <Suspense>
        <CharacterGallery
          {...{ id, name: character.name, image: character.image }}
        />
      </Suspense>

      {voiceActors.length > 0 && (
        <section className="mt-14">
          <h2 className="mb-5 font-display text-2xl font-bold">Voiced by</h2>
          <ul className={PEOPLE_GRID}>
            {voiceActors.map((actor) => (
              <li key={actor.id}>
                <PersonCard person={actor} href={`/voice-actor/${actor.id}`} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {appearances.length > 0 && (
        <section className="mt-14">
          <h2 className="mb-5 font-display text-2xl font-bold">Appears in</h2>
          <div className={CARD_GRID}>
            {appearances.map((media) => (
              <AnimeCard
                key={media.id}
                anime={media}
                kind={media.kind}
                meta={[humanize(media.kind), humanize(media.role)]
                  .filter(Boolean)
                  .join(", ")}
              />
            ))}
          </div>
        </section>
      )}
    </article>
  );
}

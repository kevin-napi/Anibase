import { seasonName, type SeasonOfYear } from "@/lib/format";
import type { AnimePreview } from "@/lib/types";
import { AnimeTicket } from "./anime-ticket";
import { NothingListed } from "./home-section";

type Props = {
  /** Most popular first. */
  anime: AnimePreview[];
  season: SeasonOfYear;
};

/** A season's most popular anime with their ranks. */
export function SeasonTickets({ anime, season }: Props) {
  if (anime.length === 0) return <NothingListed />;
  return (
    <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
      {anime.map((item, index) => (
        <AnimeTicket
          key={item.id}
          anime={item}
          rank={index + 1}
          season={seasonName(season)}
        />
      ))}
    </div>
  );
}

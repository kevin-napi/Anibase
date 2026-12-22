import Image from "next/image";
import Link from "next/link";
import type { CSSProperties } from "react";
import { displayTitle } from "@/lib/format";
import { RARITY_INFO, type LootCard, type Rarity } from "@/lib/loot";

export const rarityStyle = (rarity: Rarity) =>
  ({ "--color-accent": RARITY_INFO[rarity].color }) as CSSProperties;

type Props = { card: LootCard; copies?: number };

/** An upright ticket: the portrait, with a stub in the rarity's color. */
export function CharacterCard({ card, copies = 1 }: Props) {
  const { name, image, animeId, series, rarity } = card;
  const isRare = rarity === "backstage" || rarity === "headliner";
  return (
    <article
      style={rarityStyle(rarity)}
      className={`ticket-tall group relative flex h-full flex-col ${isRare ? "drop-shadow-[0_0_14px_var(--color-accent)]" : ""}`}
    >
      <div className="ticket-body relative aspect-[3/4] overflow-hidden rounded-t-lg bg-panel">
        <Image
          src={image}
          alt=""
          fill
          sizes="(min-width: 1024px) 240px, (min-width: 640px) 33vw, 50vw"
          className="object-cover transition-transform duration-300 group-hover:scale-105"
        />
        {copies > 1 && (
          <span className="absolute top-2 right-2 rounded-full bg-ink px-2 py-0.5 text-sm font-semibold">
            <span aria-hidden>×{copies}</span>
            <span className="sr-only">{copies} copies</span>
          </span>
        )}
      </div>
      <div className="ticket-stub flex-1 rounded-b-lg border-t-2 border-dashed border-ink bg-accent px-3 pt-3 pb-3 text-ink">
        <p className="text-xs font-semibold">{RARITY_INFO[rarity].label}</p>
        <h3 className="mt-0.5 line-clamp-2 font-display text-lg leading-tight font-bold wrap-anywhere">
          {name}
        </h3>
        <p className="mt-1 line-clamp-2 text-sm">
          {animeId ? (
            <Link
              href={`/anime/${animeId}`}
              className="after:absolute after:inset-0 group-hover:underline"
            >
              {displayTitle(series)}
            </Link>
          ) : (
            displayTitle(series)
          )}
        </p>
      </div>
    </article>
  );
}

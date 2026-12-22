"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { RARITY_INFO, type LootCard } from "@/lib/loot";
import { CharacterCard } from "./character-card";

type Props = {
  title: string;
  cards: LootCard[];
  /** For cards that were turned over on an earlier visit. */
  startShown?: boolean;
  /** Shown next to the title once every card is face up. */
  children: ReactNode;
};

/** A box's cards, face down until they're turned over. */
export function CardReveal({
  title,
  cards,
  startShown = false,
  children,
}: Props) {
  const router = useRouter();
  const [shown, setShown] = useState(() =>
    startShown ? cards.map((card) => card.id) : [],
  );
  const [message, setMessage] = useState(
    startShown ? "" : "Box opened. Turn over your cards.",
  );

  function reveal(revealed: LootCard[]) {
    const next = [...shown, ...revealed.map((card) => card.id)];
    setShown(next);
    setMessage(
      revealed
        .map(({ name, rarity }) => `${name}, ${RARITY_INFO[rarity].label}`)
        .join(". "),
    );
    // Refreshing any sooner would spoil the cards in the collection below.
    if (next.length === cards.length) router.refresh();
  }

  const hidden = cards.filter((card) => !shown.includes(card.id));
  return (
    <>
      <div className="flex min-h-10 flex-wrap items-center gap-x-4 gap-y-2">
        <h2 className="font-display text-2xl font-bold">{title}</h2>
        {hidden.length > 0 ? (
          <button
            onClick={() => reveal(hidden)}
            className="rounded-md bg-accent px-4 py-2 font-semibold text-ink hover:bg-fg hover:text-page"
          >
            Turn over all
          </button>
        ) : (
          children
        )}
      </div>
      <p role="status" className="sr-only">
        {message}
      </p>
      <ul className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {cards.map((card, index) => {
          const isShown = shown.includes(card.id);
          return (
            <li key={card.id} className="perspective-distant">
              <div
                className={`relative h-full transition-transform duration-500 transform-3d ${isShown ? "" : "rotate-y-180"}`}
              >
                <div className="h-full backface-hidden" inert={!isShown}>
                  <CharacterCard card={card} />
                </div>
                <button
                  aria-label={`Turn over card ${index + 1}`}
                  inert={isShown}
                  onClick={() => reveal([card])}
                  className="absolute inset-0 grid rotate-y-180 cursor-pointer place-items-center rounded-lg bg-accent backface-hidden hover:bg-fg hover:text-page"
                >
                  <span className="grid size-24 -rotate-6 place-items-center bg-ink font-display text-6xl font-black text-white [clip-path:polygon(6%_4%,94%_0,100%_90%,10%_100%,0_52%)]">
                    ?
                  </span>
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}

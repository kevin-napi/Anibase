"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { openDailyBox } from "@/lib/loot-actions";
import { BOX_SIZE, RARITY_INFO, type LootCard } from "@/lib/loot";
import { CharacterCard } from "./character-card";
import { StubLines, TEAR_STUB, TICKET, TicketBody } from "./ticket";

type Props = {
  /** Today's cards when the box was opened earlier. */
  opened: LootCard[] | null;
  /** Like "5h 10m". */
  nextBoxIn: string;
};

/** Tear the ticket to open today's box, then turn the cards over. */
export function DailyBox({ opened, nextBoxIn }: Props) {
  const router = useRouter();
  const [cards, setCards] = useState(opened);
  const [shown, setShown] = useState(
    () => opened?.map((card) => card.id) ?? [],
  );
  const [message, setMessage] = useState("");
  const [isPending, startTransition] = useTransition();

  function open() {
    startTransition(async () => {
      const result = await openDailyBox().catch(() => ({
        error: "We couldn't reach Anibase. Check your connection.",
      }));
      if ("error" in result) {
        setMessage(result.error);
      } else {
        setCards(result.cards);
        setMessage("Box opened. Turn over your cards.");
      }
    });
  }

  function reveal(revealed: LootCard[]) {
    const next = [...shown, ...revealed.map((card) => card.id)];
    setShown(next);
    setMessage(
      revealed
        .map(({ name, rarity }) => `${name}, ${RARITY_INFO[rarity].label}`)
        .join(". "),
    );
    // Refreshing any sooner would spoil the cards in the collection below.
    if (next.length === cards?.length) router.refresh();
  }

  if (!cards) {
    return (
      <>
        <div className={`${TICKET} max-w-3xl sm:min-h-44`}>
          <TicketBody>
            <div className="flex flex-1 flex-col justify-center p-6 sm:p-8">
              <h2 className="font-display text-3xl font-extrabold">
                Today&apos;s box is ready
              </h2>
              <p className="mt-2 max-w-md">
                {BOX_SIZE} characters from anywhere in anime and manga. The more
                popular they are, the harder they are to get.
              </p>
            </div>
          </TicketBody>
          <button
            aria-label="Tear off to open today's box"
            disabled={isPending}
            onClick={open}
            className={`${TEAR_STUB} sm:w-44`}
          >
            <StubLines
              stub={{
                top: "Admit",
                main: String(BOX_SIZE),
                bottom: isPending ? "Opening" : "Tear off to open",
              }}
            />
          </button>
        </div>
        <p role="status" className="mt-4">
          {message}
        </p>
      </>
    );
  }

  const hidden = cards.filter((card) => !shown.includes(card.id));
  return (
    <>
      <div className="flex min-h-10 flex-wrap items-center gap-x-4 gap-y-2">
        <h2 className="font-display text-2xl font-bold">Today&apos;s box</h2>
        {hidden.length > 0 ? (
          <button
            onClick={() => reveal(hidden)}
            className="rounded-md bg-accent px-4 py-2 font-semibold text-ink hover:bg-paper"
          >
            Turn over all
          </button>
        ) : (
          <p className="text-muted">Next box in {nextBoxIn}</p>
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
                  className="absolute inset-0 grid rotate-y-180 cursor-pointer place-items-center rounded-lg bg-accent backface-hidden hover:bg-paper"
                >
                  <span className="grid size-24 -rotate-6 place-items-center bg-ink font-display text-6xl font-black text-paper [clip-path:polygon(6%_4%,94%_0,100%_90%,10%_100%,0_52%)]">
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

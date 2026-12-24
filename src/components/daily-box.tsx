"use client";

import { useState, useTransition } from "react";
import { openDailyBox } from "@/lib/loot-actions";
import { BOX_SIZE, type LootCard } from "@/lib/loot";
import { CardReveal } from "./card-reveal";
import { StubLines, TEAR_STUB, TICKET, TicketBody } from "./ticket";
import { useOnLeave } from "./use-on-leave";

type Props = {
  /** Today's cards when the box was opened earlier. */
  opened: LootCard[] | null;
  /** Like "5h 10m". */
  nextBoxIn: string;
  /** On every seventh day of a streak. */
  isDouble: boolean;
};

/** Tear the ticket to open today's box, then turn the cards over. */
export function DailyBox({ opened, nextBoxIn, isDouble }: Props) {
  const [cards, setCards] = useState(opened);
  const size = isDouble ? 2 * BOX_SIZE : BOX_SIZE;
  const [message, setMessage] = useState("");
  useOnLeave(() => setMessage(""));
  const [isPending, startTransition] = useTransition();

  function open() {
    startTransition(async () => {
      const result = await openDailyBox().catch(() => ({
        error: "We couldn't reach Anistub. Check your connection.",
      }));
      if ("error" in result) {
        setMessage(result.error);
      } else {
        setCards(result.cards);
      }
    });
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
                {isDouble && "Seventh box of your streak, so it's a double! "}
                {size} characters from anywhere in anime and manga. The more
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
                main: String(size),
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

  return (
    <CardReveal title="Today's box" cards={cards} startShown={opened !== null}>
      <p className="text-muted">Next box in {nextBoxIn}</p>
    </CardReveal>
  );
}

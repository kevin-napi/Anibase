"use client";

import { useState, useTransition } from "react";
import { BOX_SIZE, type LootCard } from "@/lib/loot";
import { openGift } from "@/lib/loot-actions";
import type { GiftBox } from "@/lib/loot-data";
import { CardReveal } from "./card-reveal";
import { StubLines, TEAR_STUB, TICKET, TicketBody } from "./ticket";
import { useOnLeave } from "./use-on-leave";

type Props = {
  /** The next box to open, or null without gifts. */
  next: GiftBox | null;
};

const keyOf = ({ giftId, box }: GiftBox) => `${giftId}:${box}`;

/** Boxes that moderators gave, opened one at a time. */
export function GiftBoxes({ next }: Props) {
  const [opened, setOpened] = useState<{
    key: string;
    cards: LootCard[];
  } | null>(null);
  const [message, setMessage] = useState("");
  useOnLeave(() => setMessage(""));
  const [isPending, startTransition] = useTransition();

  function open(gift: GiftBox) {
    startTransition(async () => {
      const result = await openGift(gift.giftId, gift.box).catch(() => ({
        error: "We couldn't reach Anistub. Check your connection.",
      }));
      if ("error" in result) {
        setMessage(result.error);
      } else {
        setMessage("");
        setOpened({ key: keyOf(gift), cards: result.cards });
      }
    });
  }

  if (!next && !opened) return null;
  // The page only learns that a box is open once its cards are turned over.
  const isStale = next !== null && keyOf(next) === opened?.key;
  return (
    <section id="gifts" className="mt-8 mb-12 scroll-mt-6">
      {opened ? (
        <CardReveal key={opened.key} title="Your gift box" cards={opened.cards}>
          {next && (
            <button
              disabled={isStale || isPending}
              onClick={() => open(next)}
              className="rounded-md bg-accent px-4 py-2 font-semibold text-ink hover:bg-fg hover:text-page disabled:opacity-50"
            >
              {isPending ? "Opening" : "Open the next gift box"}
            </button>
          )}
        </CardReveal>
      ) : (
        next && <GiftTicket next={next} isPending={isPending} onOpen={open} />
      )}
      <p role="status" className="mt-4 empty:hidden">
        {message}
      </p>
    </section>
  );
}

function GiftTicket({
  next,
  isPending,
  onOpen,
}: {
  next: GiftBox;
  isPending: boolean;
  onOpen: (gift: GiftBox) => void;
}) {
  const { box, amount, note } = next;
  const left = amount - box + 1;
  const count = left === 1 ? "a gift box" : `${left} gift boxes`;
  return (
    <div
      className={`${TICKET} max-w-3xl [--color-accent:var(--color-sun)] sm:min-h-44`}
    >
      <TicketBody>
        <div className="flex flex-1 flex-col justify-center p-6 sm:p-8">
          <h2 className="font-display text-3xl font-extrabold">
            {box === 1 ? `You got ${count}` : `You have ${count} left`}
          </h2>
          {note && (
            <p className="mt-2 max-w-md wrap-anywhere">&ldquo;{note}&rdquo;</p>
          )}
          <p className="mt-1 text-muted">From the Anistub team</p>
          <p className="mt-3 max-w-md text-sm text-muted">
            {BOX_SIZE} characters{left > 1 && " in each"}, with the same odds as
            your daily box. Open {left > 1 ? "them" : "it"} whenever you like.
          </p>
        </div>
      </TicketBody>
      <button
        aria-label="Tear off to open your gift box"
        disabled={isPending}
        onClick={() => onOpen(next)}
        className={`${TEAR_STUB} sm:w-44`}
      >
        <StubLines
          stub={{
            top: "Gift",
            main: amount === 1 ? "1" : `${box} of ${amount}`,
            bottom: isPending ? "Opening" : "Tear off to open",
          }}
        />
      </button>
    </div>
  );
}

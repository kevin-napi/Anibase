"use client";

import Image from "next/image";
import { useState, useTransition } from "react";
import {
  RARITY_INFO,
  TRADE_BOX_SIZE,
  TRADE_SIZE,
  type LootCard,
  type TradeCard,
} from "@/lib/loot";
import { loadTradeChoices, tradeForBox } from "@/lib/loot-actions";
import { CardReveal } from "./card-reveal";
import { rarityStyle } from "./character-card";
import { useOnLeave } from "./use-on-leave";

const PRIMARY =
  "rounded-md bg-accent px-4 py-2 font-semibold text-ink hover:bg-fg hover:text-page disabled:opacity-50";
const SECONDARY =
  "rounded-md border border-line px-4 py-2 font-semibold hover:border-accent hover:text-accent-ink";

const OFFLINE = {
  error: "We couldn't reach Anistub. Check your connection.",
};

type Props = {
  /** How many cards someone could trade right now. */
  available: number;
};

/** Pick ten cards to give up for another box. */
export function TradeIn({ available }: Props) {
  const [choices, setChoices] = useState<TradeCard[] | null>(null);
  const [picked, setPicked] = useState<TradeCard["key"][]>([]);
  const [box, setBox] = useState<LootCard[] | null>(null);
  const [message, setMessage] = useState("");
  // The box stays: people may click away before it's there.
  useOnLeave(() => setMessage(""));
  const [isPending, startTransition] = useTransition();
  const isFull = picked.length === TRADE_SIZE;

  function choose() {
    startTransition(async () => {
      const result = await loadTradeChoices().catch(() => OFFLINE);
      setMessage("error" in result ? result.error : "");
      if ("error" in result) return;
      setBox(null);
      setPicked([]);
      setChoices(result.choices);
    });
  }

  function trade() {
    startTransition(async () => {
      const result = await tradeForBox(picked).catch(() => OFFLINE);
      setMessage("error" in result ? result.error : "");
      if ("error" in result) return;
      setChoices(null);
      setBox(result.cards);
    });
  }

  function toggle(key: TradeCard["key"]) {
    setPicked(
      picked.includes(key)
        ? picked.filter((other) => other !== key)
        : [...picked, key],
    );
  }

  const chooseButton =
    available >= TRADE_SIZE ? (
      <button disabled={isPending} onClick={choose} className={PRIMARY}>
        {box ? "Trade again" : "Choose cards"}
      </button>
    ) : (
      <p className="text-muted">
        You have {available} of the {TRADE_SIZE} cards you need.
      </p>
    );

  return (
    <div className="mt-14">
      {box ? (
        <CardReveal
          key={box.map((card) => card.id).join()}
          title="Your trade-in box"
          cards={box}
        >
          {chooseButton}
        </CardReveal>
      ) : (
        <>
          <h2 className="font-display text-2xl font-bold">Trade in cards</h2>
          <p className="mt-2 max-w-prose">
            Swap any {TRADE_SIZE} cards for another box of {TRADE_BOX_SIZE}. The
            odds are the same as in your daily box, and the cards you trade are
            gone for good.
          </p>
          {!choices && <div className="mt-4">{chooseButton}</div>}
        </>
      )}

      {choices && (
        <>
          <p className="mt-4 text-sm text-muted">
            Spares come first, then your most common cards.
            {available > choices.length &&
              ` Showing ${choices.length} of ${available}.`}
          </p>
          <ul className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-5 lg:grid-cols-10">
            {choices.map((card) => {
              const isPicked = picked.includes(card.key);
              return (
                <li key={card.key} style={rarityStyle(card.rarity)}>
                  <button
                    aria-pressed={isPicked}
                    disabled={isPending || (isFull && !isPicked)}
                    onClick={() => toggle(card.key)}
                    className="group block w-full cursor-pointer text-left disabled:cursor-default disabled:opacity-40"
                  >
                    <span
                      className={`relative block aspect-[3/4] overflow-hidden rounded-md border-b-4 border-accent bg-panel ${isPicked ? "ring-4 ring-fg" : ""}`}
                    >
                      <Image
                        src={card.image}
                        alt=""
                        fill
                        sizes="(min-width: 1024px) 120px, 33vw"
                        className={`object-cover ${isPicked ? "opacity-40" : ""}`}
                      />
                      {card.isSpare && (
                        <span className="absolute top-1.5 left-1.5 rounded-full bg-ink px-2 py-0.5 text-xs font-semibold text-white">
                          Spare
                        </span>
                      )}
                      {isPicked && (
                        <span
                          aria-hidden
                          className="absolute inset-0 grid -rotate-12 place-items-center font-display text-lg font-black"
                        >
                          Trading
                        </span>
                      )}
                    </span>
                    <span className="mt-1.5 line-clamp-2 text-sm leading-tight font-semibold wrap-anywhere">
                      {card.name}
                    </span>
                    <span className="mt-0.5 block text-xs text-accent-ink">
                      {RARITY_INFO[card.rarity].label}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="sticky bottom-0 z-20 mt-5 flex flex-wrap items-center gap-3 bg-page py-4">
            <button
              disabled={!isFull || isPending}
              onClick={trade}
              className={PRIMARY}
            >
              {isPending ? "Trading" : `Trade ${TRADE_SIZE} cards for a box`}
            </button>
            <button
              disabled={isPending}
              onClick={() =>
                setPicked(choices.slice(0, TRADE_SIZE).map((card) => card.key))
              }
              className={SECONDARY}
            >
              Pick the first {TRADE_SIZE}
            </button>
            <button
              disabled={isPending}
              onClick={() => setChoices(null)}
              className={SECONDARY}
            >
              Cancel
            </button>
            <p className="text-muted">
              {picked.length} of {TRADE_SIZE} picked
            </p>
          </div>
        </>
      )}
      <p role="alert" className="mt-3">
        {message}
      </p>
    </div>
  );
}

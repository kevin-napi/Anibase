"use client";

import { useState, useTransition } from "react";
import {
  RARITIES,
  RARITY_INFO,
  rollRarity,
  type LootCard,
  type Rarity,
} from "@/lib/loot";
import { openFreeTestBox } from "@/lib/loot-actions";
import { CardReveal } from "./card-reveal";

const BUTTON =
  "rounded-md bg-accent px-4 py-2 font-semibold text-ink hover:bg-fg hover:text-page disabled:opacity-50";
const ROLLS = 100_000;

type Counts = Partial<Record<Rarity, number>>;

function rollMany(): Counts {
  const counts: Counts = {};
  for (let i = 0; i < ROLLS; i++) {
    const rarity = rollRarity((max) => Math.floor(Math.random() * max));
    counts[rarity] = (counts[rarity] ?? 0) + 1;
  }
  return counts;
}

const sum = (counts: Counts) =>
  RARITIES.reduce((total, rarity) => total + (counts[rarity] ?? 0), 0);

/** Free boxes and a check of the odds. Only shown under `npm run dev`. */
export function TestBoxes({ pulls }: { pulls: Counts }) {
  const [box, setBox] = useState<{ cards: LootCard[]; number: number }>();
  const [rolls, setRolls] = useState<Counts>({});
  const [message, setMessage] = useState("");
  const [isPending, startTransition] = useTransition();

  function open() {
    startTransition(async () => {
      const result = await openFreeTestBox().catch(() => ({
        error: "We couldn't reach Anibase. Is npm run dev still running?",
      }));
      setMessage("error" in result ? result.error : "");
      if ("error" in result) return;
      setBox({ cards: result.cards, number: (box?.number ?? 0) + 1 });
    });
  }

  return (
    <section className="mt-14 rounded-lg border-2 border-dashed border-line p-5">
      <h2 className="font-display text-2xl font-bold">Test boxes</h2>
      <p className="mt-2 max-w-prose text-muted">
        Only on your computer, never on the live site. Cards from here join this
        collection.
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        <button disabled={isPending} onClick={open} className={BUTTON}>
          {isPending ? "Opening" : "Open a free box"}
        </button>
        <button onClick={() => setRolls(rollMany())} className={BUTTON}>
          Roll {ROLLS.toLocaleString("en")} cards
        </button>
      </div>
      <p role="alert" className="mt-3">
        {message}
      </p>

      <table className="mt-2 w-full max-w-2xl text-left">
        <thead className="text-sm text-muted">
          <tr>
            <th className="py-2 font-normal">Rarity</th>
            <th className="font-normal">Set to</th>
            <th className="font-normal">Your {sum(pulls)} pulls</th>
            <th className="font-normal">Rolled</th>
          </tr>
        </thead>
        <tbody>
          {RARITIES.toReversed().map((rarity) => (
            <tr key={rarity} className="border-t border-line">
              <td className="py-2 font-semibold">
                {RARITY_INFO[rarity].label}
              </td>
              <td>{RARITY_INFO[rarity].chance / 10}%</td>
              <td>{share(pulls, rarity)}</td>
              <td>{share(rolls, rarity)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {box && (
        <div className="mt-8">
          <CardReveal
            key={box.number}
            title={`Test box ${box.number}`}
            cards={box.cards}
          >
            {null}
          </CardReveal>
        </div>
      )}
    </section>
  );
}

function share(counts: Counts, rarity: Rarity): string {
  const total = sum(counts);
  if (total === 0) return "";
  const count = counts[rarity] ?? 0;
  return `${((count / total) * 100).toFixed(2)}% (${count})`;
}

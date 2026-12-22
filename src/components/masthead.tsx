import Image from "next/image";
import Link from "next/link";
import { displayTitle } from "@/lib/format";
import type { Spotlight } from "@/lib/spotlight";
import { Clouds } from "./scenery";

// Each letter is its own scrap of cut paper.
const SCRAPS = {
  A1: "font-display -rotate-6 bg-white text-ink [clip-path:polygon(6%_4%,94%_0,100%_90%,10%_100%,0_52%)]",
  N: "font-serif rotate-3 bg-ink text-white dark:bg-accent dark:text-ink [clip-path:polygon(0_8%,92%_0,100%_94%,5%_100%)]",
  I: "font-display -rotate-2 bg-sun text-ink [clip-path:polygon(8%_0,100%_6%,92%_100%,0_95%)]",
  B: "font-serif rotate-6 bg-white text-ink [clip-path:polygon(0_0,95%_7%,100%_100%,8%_93%)]",
  A2: "font-display -rotate-3 bg-town text-white [clip-path:polygon(5%_6%,100%_0,94%_96%,50%_100%,0_92%)]",
  S: "font-serif rotate-2 bg-white text-town [clip-path:polygon(0_5%,90%_0,100%_95%,8%_100%)]",
  E: "font-display -rotate-6 bg-ink text-white dark:bg-accent dark:text-ink [clip-path:polygon(7%_0,100%_8%,95%_100%,0_94%)]",
};

function Scrap({ id }: { id: keyof typeof SCRAPS }) {
  return (
    <span
      className={`grid h-[1.45em] min-w-[1.1em] place-items-center px-[0.12em] font-black ${SCRAPS[id]}`}
    >
      {id.charAt(0)}
    </span>
  );
}

/** The big home page logo, with a new character every month. */
export function Masthead({ spotlight }: { spotlight: Spotlight | null }) {
  return (
    <div className="relative isolate overflow-hidden bg-sky px-4 pt-8 pb-24 text-fg sm:pb-36">
      <Clouds />
      <h1
        aria-label="Anibase"
        className="flex items-center justify-center text-[clamp(1.5rem,7.5vw,5.5rem)] leading-none"
      >
        <Scrap id="A1" />
        <Scrap id="N" />
        <Scrap id="I" />
        {spotlight && (
          <Link
            href={`/anime/${spotlight.animeId}`}
            aria-label={`${spotlight.name} from ${displayTitle(spotlight.animeTitle)}`}
            className="relative z-10 -mx-[0.12em] h-[2.6em] w-[1.75em] shrink-0 rotate-3 overflow-hidden rounded-[0.08em] border-[0.07em] border-white bg-white shadow-lg transition-transform hover:rotate-0"
          >
            <Image
              src={spotlight.image}
              alt=""
              fill
              preload
              sizes="160px"
              className="object-cover"
            />
          </Link>
        )}
        <Scrap id="B" />
        <Scrap id="A2" />
        <Scrap id="S" />
        <Scrap id="E" />
      </h1>
      {spotlight && (
        <p className="mt-5 text-center text-sm">
          This month: {spotlight.name} from{" "}
          <Link
            href={`/anime/${spotlight.animeId}`}
            className="font-semibold underline hover:no-underline"
          >
            {displayTitle(spotlight.animeTitle)}
          </Link>
        </p>
      )}
    </div>
  );
}

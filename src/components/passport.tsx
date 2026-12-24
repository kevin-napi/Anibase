import Image from "next/image";
import type { ReactNode } from "react";
import { joinedOn, machineLines } from "@/lib/passport";

const PAGE = "passport-page relative flex min-w-0 flex-col p-5 sm:p-8";

/** An open passport. On phones its pages are below each other. */
export function Passport({
  left,
  right,
}: {
  left: ReactNode;
  right: ReactNode;
}) {
  return (
    <div className="paper-shadow">
      <div className="grid rounded-3xl bg-town p-2 ring-line sm:p-3 lg:grid-cols-2 dark:ring-1">
        <div
          className={`${PAGE} passport-fold rounded-t-2xl border-b-2 border-dashed border-line lg:rounded-tr-none lg:rounded-bl-2xl lg:border-r-2 lg:border-b-0`}
        >
          {left}
        </div>
        <div
          className={`${PAGE} rounded-b-2xl lg:rounded-tr-2xl lg:rounded-bl-none`}
        >
          {right}
        </div>
      </div>
    </div>
  );
}

export function PassportPhoto({
  name,
  image,
  isSmall = false,
}: {
  name: string;
  image: string | null;
  isSmall?: boolean;
}) {
  return (
    <div
      className={`h-fit shrink-0 border border-muted bg-panel p-1 ${isSmall ? "w-15" : "w-26 sm:w-36 sm:p-1.5"}`}
    >
      <div className="relative grid aspect-[3/4] place-items-center overflow-hidden bg-sky">
        {image ? (
          <Image
            src={image}
            alt=""
            fill
            sizes={isSmall ? "60px" : "(min-width: 640px) 144px, 104px"}
            preload
            referrerPolicy="no-referrer"
            className="object-cover"
          />
        ) : (
          <span
            aria-hidden
            className={`font-display font-extrabold ${isSmall ? "text-2xl" : "text-6xl sm:text-7xl"}`}
          >
            {[...name][0]?.toUpperCase()}
          </span>
        )}
      </div>
    </div>
  );
}

type ZoneProps = { name: string; handle: string; joinedAt: Date };

/** When someone joined, and the same for passport scanners. */
export function MachineZone({ joinedAt, ...person }: ZoneProps) {
  return (
    <div className="mt-auto pt-7">
      <p className="text-sm text-muted">{joinedOn(joinedAt)}</p>
      <div
        aria-hidden
        className="mt-2 overflow-hidden border-t border-line pt-3 font-mono text-xs leading-relaxed tracking-[0.18em] whitespace-nowrap text-muted select-none sm:text-sm"
      >
        {machineLines(person, joinedAt).map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>
    </div>
  );
}

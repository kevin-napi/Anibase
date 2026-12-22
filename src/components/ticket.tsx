import Image from "next/image";
import type { ReactNode } from "react";
import type { Stub } from "@/lib/ticket";

// A ticket is a flex container holding a TicketBody and then a stub. The stub
// is at the end on wide screens and along the bottom on phones.
export const TICKET = "paper-shadow relative flex flex-col sm:flex-row";

const STUB =
  "ticket-stub flex shrink-0 items-baseline justify-center gap-2 rounded-b-lg border-t-2 border-dashed border-ink/35 bg-accent px-3 py-2 text-center text-ink sm:w-32 sm:flex-col sm:items-center sm:gap-0 sm:rounded-r-lg sm:rounded-bl-none sm:border-t-0 sm:border-l-2";

/** For a stub that is a button: it tilts on hover and tears off when used. */
export const TEAR_STUB = `${STUB} relative origin-top-left cursor-pointer transition duration-300 hover:rotate-1 hover:bg-fg hover:text-page focus-visible:-outline-offset-6! focus-visible:outline-ink! disabled:translate-y-2 disabled:rotate-2 disabled:opacity-50 sm:origin-bottom-left sm:hover:rotate-3 sm:disabled:translate-x-3 sm:disabled:translate-y-0 sm:disabled:rotate-6`;

/** For the stub of a row on a list, inside a small `ticket-wide` ticket. */
export const ROW_STUB =
  "ticket-stub flex w-14 shrink-0 flex-col items-center justify-center rounded-r-lg border-l-2 border-dashed border-ink/35 bg-accent text-center text-xs font-semibold text-ink sm:w-20";

export function TicketBody({ children }: { children: ReactNode }) {
  return (
    <div className="ticket-body flex min-w-0 flex-1 overflow-hidden rounded-t-lg bg-panel sm:rounded-l-lg sm:rounded-tr-none">
      {children}
    </div>
  );
}

type CutImageProps = {
  src: string | null | undefined;
  alt?: string;
  color?: string | null;
  sizes: string;
  preload?: boolean;
  /** Sets the width. */
  className: string;
};

/** A picture whose right edge is cut at an angle. */
export function CutImage({
  src,
  alt = "",
  color,
  sizes,
  preload,
  className,
}: CutImageProps) {
  return (
    <div
      className={`relative shrink-0 bg-line [clip-path:polygon(0_0,100%_0,84%_100%,0_100%)] ${className}`}
      style={{ backgroundColor: color ?? undefined }}
    >
      {src && (
        <Image
          src={src}
          alt={alt}
          fill
          sizes={sizes}
          preload={preload}
          className="object-cover transition-transform duration-300 group-hover:scale-105"
        />
      )}
    </div>
  );
}

function mainSize(text: string) {
  if (text.length > 4) return "sm:text-2xl";
  return text.length > 2 ? "sm:text-4xl" : "sm:text-5xl";
}

export function StubLines({ stub }: { stub: Stub }) {
  return (
    <>
      <span className="text-sm font-semibold">{stub.top}</span>{" "}
      <span
        className={`font-display text-2xl leading-none font-extrabold sm:my-1 ${mainSize(stub.main)}`}
      >
        {stub.main}
      </span>{" "}
      <span className="text-sm font-semibold">{stub.bottom}</span>
    </>
  );
}

/**
 * A stub that only shows information. Clicks pass through it to a link
 * stretched over the ticket, and it tilts when that ticket is a hover group.
 */
export function TicketStub({
  stub,
  className = "",
}: {
  stub: Stub;
  className?: string;
}) {
  return (
    <div
      className={`${STUB} pointer-events-none origin-top-left transition-transform duration-300 group-hover:rotate-1 sm:origin-bottom-left sm:group-hover:rotate-3 ${className}`}
    >
      <StubLines stub={stub} />
    </div>
  );
}

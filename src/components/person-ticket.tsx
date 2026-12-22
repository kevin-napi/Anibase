import type { ReactNode } from "react";
import { favouritesStub } from "@/lib/ticket";
import type { Person } from "@/lib/types";
import { CutImage, TICKET, TicketBody, TicketStub } from "./ticket";

type Props = {
  person: Person & {
    nativeName: string | null;
    favourites: number;
    siteUrl: string;
  };
  /** Short details like gender or language. */
  facts: (string | null | false)[];
  children?: ReactNode;
};

/** The ticket at the top of a character's or voice actor's page. */
export function PersonTicket({ person, facts, children }: Props) {
  return (
    <div className={`${TICKET} sm:min-h-80`}>
      <TicketBody>
        <CutImage
          src={person.image}
          alt={`Portrait of ${person.name}`}
          sizes="(min-width: 640px) 240px, 128px"
          preload
          className="w-32 sm:w-60"
        />
        <div className="flex min-w-0 flex-1 flex-col py-5 pr-4 pl-2 sm:py-7 sm:pr-8 sm:pl-4">
          <h1 className="font-display text-2xl leading-tight font-extrabold text-balance wrap-anywhere sm:text-4xl lg:text-5xl">
            {person.name}
          </h1>
          {person.nativeName && (
            <p className="mt-2 text-muted">{person.nativeName}</p>
          )}
          <p className="mt-4">{facts.filter(Boolean).join(", ")}</p>
          {children}
          <p className="mt-auto pt-6">
            <a
              className="underline hover:text-accent-ink"
              href={person.siteUrl}
            >
              View on AniList
            </a>
          </p>
        </div>
      </TicketBody>
      <TicketStub
        stub={favouritesStub(person.favourites)}
        className="lg:w-44"
      />
    </div>
  );
}

export function PersonSkeleton() {
  return (
    <div role="status" className="animate-pulse">
      <span className="sr-only">Loading</span>
      <div className="h-80 rounded-lg bg-panel" />
    </div>
  );
}

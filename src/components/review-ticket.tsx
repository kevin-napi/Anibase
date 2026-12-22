import type { ReactNode } from "react";
import { reviewerProgress } from "@/lib/review";
import type { Review } from "@/lib/review-data";
import { Blocked } from "./blocked";
import { ReviewText } from "./review-text";
import { TICKET, TicketBody, TicketStub } from "./ticket";

// In UTC, so the server and everyone's browser agree on the day.
const day = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeZone: "UTC",
});

type Props = {
  review: Review;
  /** The episodes or chapters of what's reviewed. */
  length: number | null;
  /** Who wrote it, or what it's about. */
  children: ReactNode;
  footer?: ReactNode;
  /** Whether the reader blocked the writer. */
  isBlocked?: boolean;
};

/** One review, with its writer's rating on the stub. */
export function ReviewTicket({
  review,
  length,
  children,
  footer,
  isBlocked = false,
}: Props) {
  const { kind, entry, body, hasSpoilers, createdAt, updatedAt } = review;
  const wasEdited = updatedAt.getTime() > createdAt.getTime();
  const meta = [
    entry && reviewerProgress(kind, entry, length),
    day.format(createdAt) + (wasEdited ? " (edited)" : ""),
  ];
  return (
    <li className={TICKET}>
      <TicketBody>
        <div className="min-w-0 flex-1 p-5">
          {children}
          <p className="mt-1 text-sm text-muted">
            {meta.filter(Boolean).join(". ")}
          </p>
          {isBlocked ? (
            <div className="mt-3">
              <Blocked what="review">
                <ReviewText body={body} hasSpoilers={hasSpoilers} />
              </Blocked>
            </div>
          ) : (
            <ReviewText body={body} hasSpoilers={hasSpoilers} />
          )}
          {footer}
        </div>
      </TicketBody>
      <TicketStub
        stub={
          entry?.score
            ? {
                top: "Rated it",
                main: String(entry.score),
                bottom: "out of 10",
              }
            : { top: "Rating", main: "?", bottom: "Not rated" }
        }
      />
    </li>
  );
}

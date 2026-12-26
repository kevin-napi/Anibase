"use client";

import { useRef, useState, useTransition } from "react";
import { removeUploadedPicture } from "@/lib/picture-actions";
import { TICKET_BUTTON, TicketLabel } from "./ticket-button";
import { useOnLeave } from "./use-on-leave";

type Props = {
  userId: string;
  name: string;
  /** Null when they don't use an uploaded picture. */
  pictureId: string | null;
};

/** For staff, on the profile of someone who uploaded their picture. */
export function RemovePicture({ userId, name, pictureId }: Props) {
  const [message, setMessage] = useState("");
  useOnLeave(() => setMessage(""));
  const [isPending, startTransition] = useTransition();
  const messageRef = useRef<HTMLParagraphElement>(null);

  function run(id: string) {
    const question = `Remove the picture of ${name}? It's deleted for good, and they go back to their initial.`;
    if (isPending || !window.confirm(question)) return;
    setMessage("");
    startTransition(async () => {
      const { error } = await removeUploadedPicture(userId, id).catch(() => ({
        error: "We couldn't reach Anistub. Check your connection.",
      }));
      setMessage(error ?? "Done. The picture is gone.");
      // The button that was pressed is about to go.
      if (!error) messageRef.current?.focus();
    });
  }

  return (
    <div className="contents">
      {pictureId && (
        <button
          aria-disabled={isPending}
          onClick={() => run(pictureId)}
          className={`${TICKET_BUTTON} aria-disabled:opacity-60`}
        >
          <TicketLabel icon="picture">
            Remove picture<span className="sr-only"> of {name}</span>
          </TicketLabel>
        </button>
      )}
      <p
        ref={messageRef}
        tabIndex={-1}
        role="status"
        className="order-last basis-full text-sm empty:sr-only"
      >
        {message}
      </p>
    </div>
  );
}

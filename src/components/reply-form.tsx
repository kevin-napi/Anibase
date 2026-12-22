"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { reply } from "@/lib/forum-actions";
import { quotePost } from "@/lib/post-text";
import { PostFields, type DraftImage } from "./post-fields";
import { useForumAction } from "./use-forum-action";

const QUOTE = "anibase:quote";

/** Adds someone's words to the reply at the bottom of the page. */
export function QuoteButton({ name, body }: { name: string; body: string }) {
  return (
    <button
      onClick={() =>
        window.dispatchEvent(
          new CustomEvent(QUOTE, { detail: quotePost(name, body) }),
        )
      }
      className="text-sm text-muted underline hover:text-accent-ink"
    >
      Quote<span className="sr-only"> {name}</span>
    </button>
  );
}

export function ReplyForm({ topicId }: { topicId: number }) {
  const [body, setBody] = useState("");
  const [images, setImages] = useState<DraftImage[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const { error, isPending, run } = useForumAction();

  useEffect(() => {
    function quote(event: Event) {
      const { detail } = event as CustomEvent<string>;
      setBody((current) =>
        current.trim() ? `${current.trimEnd()}\n\n${detail}` : detail,
      );
      textRef.current?.focus();
    }
    window.addEventListener(QUOTE, quote);
    return () => window.removeEventListener(QUOTE, quote);
  }, []);

  function submit(event: FormEvent) {
    event.preventDefault();
    run(
      () => reply(topicId, { body, images: images.map(({ id }) => id) }),
      () => {
        setBody("");
        setImages([]);
      },
    );
  }

  return (
    <form
      onSubmit={submit}
      className="rounded-lg bg-panel p-5 shadow-[0_3px_0_var(--color-line)]"
    >
      <PostFields
        label="Your reply"
        body={body}
        setBody={setBody}
        images={images}
        setImages={setImages}
        isUploading={isUploading}
        setIsUploading={setIsUploading}
        textRef={textRef}
      />
      <button
        disabled={isPending || isUploading}
        className="mt-3 rounded-md bg-accent px-5 py-2.5 font-semibold text-ink hover:bg-fg hover:text-page disabled:opacity-60"
      >
        Post reply
      </button>
      <p role="alert" className="mt-3 empty:sr-only">
        {error}
      </p>
    </form>
  );
}

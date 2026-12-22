"use client";

import { useState, type FormEvent } from "react";
import { MAX_TITLE, MIN_TITLE, type PollInput } from "@/lib/forum";
import { startTopic } from "@/lib/forum-actions";
import { EMPTY_POLL, PollFields } from "./poll-fields";
import { PostFields, type DraftImage } from "./post-fields";
import { useForumAction } from "./use-forum-action";

export function NewTopicForm({ board }: { board: string }) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [images, setImages] = useState<DraftImage[]>([]);
  const [poll, setPoll] = useState<PollInput | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const { error, isPending, run } = useForumAction();

  function submit(event: FormEvent) {
    event.preventDefault();
    const post = { body, images: images.map(({ id }) => id) };
    run(
      () => startTopic(board, { title, post, poll }),
      () => {
        // Next.js keeps this page around, and with it what was typed.
        setTitle("");
        setBody("");
        setImages([]);
        setPoll(null);
      },
    );
  }

  return (
    <form
      onSubmit={submit}
      className="space-y-6 rounded-lg bg-panel p-5 shadow-[0_3px_0_var(--color-line)] sm:p-7"
    >
      <label className="block font-semibold">
        Title
        <input
          required
          minLength={MIN_TITLE}
          maxLength={MAX_TITLE}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          className="mt-2 block w-full rounded-md border border-line bg-page px-3 py-2 font-normal"
        />
      </label>
      <PostFields
        label="Post"
        body={body}
        setBody={setBody}
        images={images}
        setImages={setImages}
        isUploading={isUploading}
        setIsUploading={setIsUploading}
      />
      {poll && <PollFields poll={poll} setPoll={setPoll} />}
      <button
        type="button"
        onClick={() => setPoll(poll ? null : EMPTY_POLL)}
        className="block underline hover:text-accent-ink"
      >
        {poll ? "Remove the poll" : "Add a poll"}
      </button>
      <div>
        <button
          disabled={isPending || isUploading}
          className="rounded-md bg-accent px-5 py-2.5 font-semibold text-ink hover:bg-fg hover:text-page disabled:opacity-60"
        >
          Post topic
        </button>
        <p role="alert" className="mt-3 empty:sr-only">
          {error}
        </p>
      </div>
    </form>
  );
}

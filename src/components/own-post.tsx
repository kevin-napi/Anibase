"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { editPost, removeOwnPost } from "@/lib/forum-actions";
import { PostFields, type DraftImage } from "./post-fields";
import { useForumAction } from "./use-forum-action";

const QUIET = "text-sm text-muted underline hover:text-accent-ink";

type Props = {
  postId: number;
  board: string;
  body: string;
  images: DraftImage[];
  /** What deleting takes along, or null when that isn't possible. */
  deletes: "post" | "topic" | null;
  /** The post as everyone sees it. */
  children: ReactNode;
};

/** Someone's own post, which they can change or delete. */
export function OwnPost({
  postId,
  board,
  body: saved,
  images: savedImages,
  deletes,
  children,
}: Props) {
  const [isEditing, setIsEditing] = useState(false);
  const [body, setBody] = useState(saved);
  const [images, setImages] = useState(savedImages);
  const [isUploading, setIsUploading] = useState(false);
  const { error, isPending, run } = useForumAction();

  function submit(event: FormEvent) {
    event.preventDefault();
    run(
      () => editPost(postId, { body, images: images.map(({ id }) => id) }),
      () => setIsEditing(false),
    );
  }

  return (
    <>
      {isEditing ? (
        <form onSubmit={submit}>
          <PostFields
            label="Edit your post"
            body={body}
            setBody={setBody}
            images={images}
            setImages={setImages}
            isUploading={isUploading}
            setIsUploading={setIsUploading}
          />
          <div className="mt-3 flex items-center gap-4">
            <button
              disabled={isPending || isUploading}
              className="rounded-md bg-accent px-4 py-2 font-semibold text-ink hover:bg-fg hover:text-page disabled:opacity-60"
            >
              Save
            </button>
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="py-2 underline hover:text-accent-ink"
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <>
          {children}
          <div className="mt-4 flex gap-5">
            <button
              onClick={() => {
                setBody(saved);
                setImages(savedImages);
                setIsEditing(true);
              }}
              className={QUIET}
            >
              Edit
            </button>
            {deletes && (
              <button
                disabled={isPending}
                onClick={() => {
                  if (
                    window.confirm(
                      `Delete this ${deletes}? This can't be undone.`,
                    )
                  ) {
                    run(() => removeOwnPost(postId, board));
                  }
                }}
                className={QUIET}
              >
                Delete {deletes}
              </button>
            )}
          </div>
        </>
      )}
      <p role="alert" className="mt-2 text-sm empty:sr-only">
        {error}
      </p>
    </>
  );
}

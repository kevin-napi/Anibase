"use client";

import Image from "next/image";
import {
  useId,
  useRef,
  useState,
  type ClipboardEvent,
  type Dispatch,
  type RefObject,
  type SetStateAction,
} from "react";
import { MAX_POST, MAX_POST_IMAGES } from "@/lib/forum";
import { uploadImage } from "@/lib/forum-actions";
import { shrinkImage } from "@/lib/shrink-image";

const TOOL =
  "rounded-md border border-line px-3 py-1.5 text-sm font-semibold hover:border-accent hover:text-accent-ink disabled:opacity-60";

/** A picture in a post being written. */
export type DraftImage = { id: string; url: string };

type Props = {
  label: string;
  body: string;
  setBody: Dispatch<SetStateAction<string>>;
  images: DraftImage[];
  setImages: Dispatch<SetStateAction<DraftImage[]>>;
  isUploading: boolean;
  setIsUploading: (isUploading: boolean) => void;
  textRef?: RefObject<HTMLTextAreaElement | null>;
};

/** The text and pictures of a post. */
export function PostFields({
  label,
  body,
  setBody,
  images,
  setImages,
  isUploading,
  setIsUploading,
  textRef,
}: Props) {
  const ownRef = useRef<HTMLTextAreaElement>(null);
  const ref = textRef ?? ownRef;
  const fileRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const id = useId();

  /** Puts marks around the selected text, or around the cursor. */
  function wrap(mark: string) {
    const area = ref.current;
    if (!area) return;
    const { selectionStart: start, selectionEnd: end } = area;
    setBody(
      body.slice(0, start) +
        mark +
        body.slice(start, end) +
        mark +
        body.slice(end),
    );
    requestAnimationFrame(() => {
      area.focus();
      area.setSelectionRange(start + mark.length, end + mark.length);
    });
  }

  async function add(files: File[]) {
    const room = MAX_POST_IMAGES - images.length;
    setError(
      files.length > room
        ? `Posts can have up to ${MAX_POST_IMAGES} images.`
        : "",
    );
    setIsUploading(true);
    for (const file of files.slice(0, room)) {
      const blob = await shrinkImage(file);
      if (!blob) {
        setError(
          `We couldn't use ${file.name}. Try a JPEG, PNG or WebP, or a GIF up to 2 MB.`,
        );
        continue;
      }
      const form = new FormData();
      form.set("file", blob);
      const result = await uploadImage(form).catch(() => ({
        error: "We couldn't reach Anibase. Check your connection.",
      }));
      if ("error" in result) {
        setError(result.error);
        break;
      }
      const url = URL.createObjectURL(blob);
      setImages((current) => [...current, { id: result.id, url }]);
    }
    setIsUploading(false);
  }

  function paste(event: ClipboardEvent) {
    const files = [...event.clipboardData.files].filter((file) =>
      file.type.startsWith("image/"),
    );
    if (files.length === 0 || isUploading) return;
    event.preventDefault();
    add(files);
  }

  return (
    <div>
      <label htmlFor={id} className="block font-semibold">
        {label}
      </label>
      <textarea
        ref={ref}
        id={id}
        rows={7}
        maxLength={MAX_POST}
        value={body}
        onChange={(event) => setBody(event.target.value)}
        onPaste={paste}
        className="mt-2 block w-full rounded-md border border-line bg-page px-3 py-2"
      />
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" onClick={() => wrap("**")} className={TOOL}>
          Bold
        </button>
        <button type="button" onClick={() => wrap("||")} className={TOOL}>
          Spoiler
        </button>
        <button
          type="button"
          disabled={isUploading || images.length >= MAX_POST_IMAGES}
          onClick={() => fileRef.current?.click()}
          className={TOOL}
        >
          {isUploading ? "Adding images…" : "Add images"}
        </button>
        <input
          ref={fileRef}
          type="file"
          multiple
          hidden
          aria-label="Images"
          accept="image/jpeg,image/png,image/webp,image/gif"
          onChange={(event) => {
            add([...(event.target.files ?? [])]);
            event.target.value = ""; // So the same file can be picked again.
          }}
        />
      </div>
      {images.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-3">
          {images.map((image, index) => (
            <li key={image.id} className="w-28">
              <Image
                src={image.url}
                alt={`Image ${index + 1}`}
                width={112}
                height={112}
                className="size-28 rounded-md bg-page object-cover"
              />
              <button
                type="button"
                onClick={() =>
                  setImages((current) =>
                    current.filter(({ id }) => id !== image.id),
                  )
                }
                className="mt-1 text-sm underline hover:text-accent-ink"
              >
                Remove<span className="sr-only"> image {index + 1}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <p role="alert" className="mt-2 text-sm empty:sr-only">
        {error}
      </p>
    </div>
  );
}

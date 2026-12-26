"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import {
  avatarArea,
  CENTERED,
  cropArea,
  MAX_ZOOM,
  moveCrop,
  placeIn,
  type Area,
  type Crop,
} from "@/lib/crop";
import { drawPicture, openPicture, PICTURE_TYPES } from "@/lib/draw-picture";
import { uploadPicture } from "@/lib/picture-actions";
import { PassportPhoto } from "./passport";
import { useOnLeave } from "./use-on-leave";

const PLAIN =
  "rounded-md border border-line px-4 py-2 font-semibold hover:border-accent hover:text-accent-ink aria-disabled:opacity-60";

/** How far an arrow key moves the photo, as a part of its frame. */
const STEP = 0.04;
const ARROWS: Record<string, [right: number, down: number]> = {
  ArrowLeft: [-STEP, 0],
  ArrowRight: [STEP, 0],
  ArrowUp: [0, -STEP],
  ArrowDown: [0, STEP],
};

type Props = { name: string; image: string | null };

/**
 * The photo in someone's own passport, which they can change right there. Goes
 * in a grid with two columns: the controls take a row of their own below.
 */
export function PhotoEditor({ name, image }: Props) {
  const [picture, setPicture] = useState<HTMLImageElement | null>(null);
  const [crop, setCrop] = useState<Crop>(CENTERED);
  const [error, setError] = useState("");
  const [isSaved, setIsSaved] = useState(false);
  const [isPending, startTransition] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const changeRef = useRef<HTMLButtonElement>(null);
  /**
   * The file that's being opened, which takes a moment for a large one. Null
   * once it isn't wanted any more.
   */
  const openingFile = useRef<File>(null);
  /** Whether what had the focus is about to go. */
  const movesFocus = useRef(false);
  /** Where the pointer was while dragging. */
  const lastPoint = useRef<{ x: number; y: number }>(null);
  const hintId = useId();

  useEffect(() => {
    if (!movesFocus.current) return;
    movesFocus.current = false;
    (picture ? frameRef : changeRef).current?.focus();
  }, [picture]);

  useOnLeave(() => {
    openingFile.current = null;
    show(null);
    setError("");
    setIsSaved(false);
  });

  /** Null goes back to the photo they have. */
  function show(next: HTMLImageElement | null) {
    if (picture) URL.revokeObjectURL(picture.src);
    setPicture(next);
    setCrop(CENTERED);
  }

  async function pick(file: File) {
    // What's being saved stays until that's done.
    if (isPending) return;
    openingFile.current = file;
    setError("");
    setIsSaved(false);
    const next = await openPicture(file);
    if (openingFile.current !== file) {
      if (next) URL.revokeObjectURL(next.src);
      return;
    }
    if (!next) {
      setError(
        file.type === "image/gif"
          ? "GIFs don't work here. Try a JPEG, PNG or WebP."
          : "We couldn't open that. Try a JPEG, PNG or WebP.",
      );
      return;
    }
    movesFocus.current = true;
    show(next);
  }

  function cancel() {
    if (isPending) return;
    openingFile.current = null;
    movesFocus.current = true;
    setError("");
    show(null);
  }

  function save(from: HTMLImageElement, area: Area) {
    if (isPending) return;
    openingFile.current = null;
    setError("");
    startTransition(async () => {
      const blob = await drawPicture(from, area).catch(() => null);
      if (!blob) {
        setError("We couldn't use that picture. Try another one.");
        return;
      }
      const form = new FormData();
      form.set("file", blob);
      const result = await uploadPicture(form).catch(() => ({
        error: "We couldn't reach Anistub. Check your connection.",
      }));
      // Together with the new photo, so the old one doesn't show in between.
      startTransition(() => {
        if (result.error) {
          setError(result.error);
          return;
        }
        // Unless they left the page meanwhile, which closes this.
        movesFocus.current = frameRef.current !== null;
        show(null);
        setIsSaved(true);
      });
    });
  }

  const move = (right: number, down: number) => {
    if (!picture || isPending) return;
    const size = sizeOf(picture);
    setCrop((current) => moveCrop(size, current, right, down));
  };

  function press(event: KeyboardEvent) {
    if (!Object.hasOwn(ARROWS, event.key)) return;
    event.preventDefault(); // Or the page would scroll.
    move(...ARROWS[event.key]);
  }

  function drag(event: PointerEvent<HTMLDivElement>) {
    const { currentTarget: frame, pointerId } = event;
    const last = lastPoint.current;
    if (!last || !frame.hasPointerCapture(pointerId)) return;
    // Not from movementX, which some browsers count in pixels of the screen.
    lastPoint.current = { x: event.clientX, y: event.clientY };
    move(
      (event.clientX - last.x) / frame.clientWidth,
      (event.clientY - last.y) / frame.clientHeight,
    );
  }

  const area = picture && cropArea(sizeOf(picture), crop);
  return (
    <>
      <div className="sm:row-span-2">
        {picture && area ? (
          <div className="w-36 border border-muted bg-panel p-1 sm:w-48 sm:p-1.5">
            <div
              ref={frameRef}
              role="application"
              tabIndex={0}
              aria-label="Your new photo"
              aria-describedby={hintId}
              onKeyDown={press}
              onPointerDown={(event) => {
                if (event.button !== 0 || !event.isPrimary) return;
                lastPoint.current = { x: event.clientX, y: event.clientY };
                event.currentTarget.setPointerCapture(event.pointerId);
              }}
              onPointerMove={drag}
              className="relative aspect-[3/4] cursor-grab touch-none overflow-hidden bg-white select-none active:cursor-grabbing"
            >
              <Part of={picture} area={area} />
            </div>
          </div>
        ) : (
          <>
            <PassportPhoto name={name} image={image} />
            <button
              ref={changeRef}
              type="button"
              aria-disabled={isPending}
              onClick={() => !isPending && fileRef.current?.click()}
              className="mt-1 block w-full py-1 text-center text-sm underline hover:text-accent-ink aria-disabled:opacity-60"
            >
              Change photo
            </button>
          </>
        )}
        <input
          ref={fileRef}
          type="file"
          hidden
          aria-label="Photo"
          accept={PICTURE_TYPES.join()}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) pick(file);
            event.target.value = ""; // So the same file can be picked again.
          }}
        />
      </div>
      <div className="order-last col-span-2">
        {picture && area && (
          <div
            role="group"
            aria-label="Change photo"
            className="mt-5 border-t border-line pt-5"
          >
            <p id={hintId}>Drag the photo to move it, or use the arrow keys.</p>
            <div className="mt-4 flex flex-wrap items-center gap-x-8 gap-y-4">
              <label className="min-w-0 flex-1 basis-48 font-semibold">
                Zoom
                <input
                  type="range"
                  min={1}
                  max={MAX_ZOOM}
                  step={0.05}
                  value={crop.zoom}
                  disabled={isPending}
                  aria-valuetext={`${Math.round(crop.zoom * 100)}%`}
                  onChange={(event) => {
                    const zoom = event.target.valueAsNumber;
                    setCrop((current) => ({ ...current, zoom }));
                  }}
                  className="zoom-slider mt-1 block w-full"
                />
              </label>
              <div className="flex items-center gap-3">
                <div className="relative size-14 shrink-0 overflow-hidden rounded-full bg-white">
                  <Part of={picture} area={avatarArea(area)} />
                </div>
                <p className="text-sm text-muted">How it looks in the forum</p>
              </div>
            </div>
            <p className="mt-4 text-sm text-muted">
              Only upload pictures that are OK for everyone to see. Moderators
              can remove them.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              {/* Not with disabled, which would lose the place of whoever uses
                  a keyboard. */}
              <button
                type="button"
                aria-disabled={isPending}
                onClick={() => save(picture, area)}
                className="rounded-md bg-accent px-4 py-2 font-semibold text-ink hover:bg-fg hover:text-page aria-disabled:opacity-60"
              >
                {isPending ? "Saving…" : "Save photo"}
              </button>
              <button
                type="button"
                aria-disabled={isPending}
                onClick={() => !isPending && fileRef.current?.click()}
                className={PLAIN}
              >
                Pick another
              </button>
              <button
                type="button"
                aria-disabled={isPending}
                onClick={cancel}
                className={PLAIN}
              >
                Cancel
              </button>
            </div>
          </div>
        )}
        <p role="alert" className="mt-3 empty:sr-only">
          {error}
        </p>
        <p role="status" className="sr-only">
          {isSaved && "Your photo is saved."}
        </p>
      </div>
    </>
  );
}

const sizeOf = ({ naturalWidth, naturalHeight }: HTMLImageElement) => ({
  width: naturalWidth,
  height: naturalHeight,
});

/** Shows only this part of a picture, in the box around it. */
function Part({ of: picture, area }: { of: HTMLImageElement; area: Area }) {
  return (
    // It's on their own device, so there's nothing for Next.js to load better.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={picture.src}
      alt=""
      draggable={false}
      className="absolute max-w-none"
      style={placeIn(sizeOf(picture), area)}
    />
  );
}

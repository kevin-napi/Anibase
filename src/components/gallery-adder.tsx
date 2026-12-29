"use client";

import { useEffect, useId, useRef, useState } from "react";
import { AT_TOP, CARD_SIZE, cropArea, type Crop } from "@/lib/crop";
import { drawPicture, openPicture, PICTURE_TYPES } from "@/lib/draw-picture";
import { MAX_AT_ONCE, MAX_GALLERY } from "@/lib/gallery";
import { addGalleryPicture } from "@/lib/gallery-actions";
import { CropFrame, Part, sizeOf, ZoomSlider } from "./crop-frame";
import { GALLERY_GRID } from "./gallery-grid";
import { useOnLeave } from "./use-on-leave";

type Item = {
  key: number;
  picture: HTMLImageElement;
  crop: Crop;
  /** Why it wasn't added. */
  error?: string;
};

type Props = {
  characterId: number;
  name: string;
  /** How many more the character can have. */
  room: number;
};

const plural = (count: number) =>
  count === 1 ? "1 picture" : `${count} pictures`;
const areaOf = ({ picture, crop }: Item) =>
  cropArea(sizeOf(picture), crop, CARD_SIZE);

const forget = ({ picture }: Item) => URL.revokeObjectURL(picture.src);

let lastKey = 0;

/** Where pictures are prepared and added to a character's gallery. */
export function GalleryAdder({ characterId, name, room }: Props) {
  const [items, setItems] = useState<Item[]>([]);
  /** The one whose crop is being changed. */
  const [openKey, setOpenKey] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [isOver, setIsOver] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const frameRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const messageRef = useRef<HTMLParagraphElement>(null);
  /** Changes when they leave, so that what was still opening isn't added. */
  const visit = useRef(0);
  const hintId = useId();
  const open = items.find(({ key }) => key === openKey);
  const max = Math.min(room, MAX_AT_ONCE);

  useEffect(() => {
    if (openKey !== null) frameRef.current?.focus();
  }, [openKey]);

  useOnLeave(() => {
    visit.current++;
    // What's still opening or being added forgets them itself.
    if (!isBusy) items.forEach(forget);
    setItems([]);
    setOpenKey(null);
    setMessage("");
  });

  async function pick(files: File[]) {
    if (isBusy || files.length === 0) return;
    const thisVisit = visit.current;
    const free = max - items.length;
    setIsBusy(true);
    setMessage("Opening…");
    const added: Item[] = [];
    let failed = 0;
    // One by one, as large photos take a lot of memory.
    for (const file of files.slice(0, Math.max(free, 0))) {
      const picture = await openPicture(file);
      if (picture) added.push({ key: ++lastKey, picture, crop: AT_TOP });
      else failed++;
    }
    setIsBusy(false);
    if (visit.current !== thisVisit) {
      [...items, ...added].forEach(forget);
      return;
    }
    setItems((current) => [...current, ...added]);
    setMessage(
      [
        failed > 0 &&
          `We couldn't open ${plural(failed)}. Try a JPEG, PNG or WebP.`,
        files.length > free &&
          `Only ${plural(max)} fit at once, so we left out the rest.`,
      ]
        .filter(Boolean)
        .join(" "),
    );
  }

  function leaveOut(item: Item) {
    if (isBusy) return;
    forget(item);
    setItems((current) => current.filter(({ key }) => key !== item.key));
    if (openKey === item.key) setOpenKey(null);
    // The button that was pressed is about to go.
    (inputRef.current ?? messageRef.current)?.focus();
  }

  async function add() {
    if (isBusy || items.length === 0) return;
    const thisVisit = visit.current;
    setIsBusy(true);
    setOpenKey(null);
    const failed: Item[] = [];
    for (const [index, item] of items.entries()) {
      setMessage(`Adding ${index + 1} of ${items.length}…`);
      const error = await send(characterId, item);
      if (error) {
        failed.push(item);
        setItems((current) =>
          current.map((it) => (it.key === item.key ? { ...it, error } : it)),
        );
      } else {
        setItems((current) => current.filter(({ key }) => key !== item.key));
        forget(item);
      }
    }
    setIsBusy(false);
    const done = plural(items.length - failed.length);
    if (visit.current !== thisVisit) {
      // They left meanwhile, so what didn't work isn't on the page any more.
      failed.forEach(forget);
      setMessage(
        failed.length > 0
          ? `${done} added, but ${plural(failed.length)} didn't work.`
          : `Done. ${done} added.`,
      );
      return;
    }
    setMessage(
      failed.length > 0
        ? `${done} added. The others are still here.`
        : `Done. ${done} added.`,
    );
    messageRef.current?.focus();
  }

  const change = (update: (crop: Crop) => Crop) =>
    setItems((current) =>
      current.map((it) =>
        it.key === openKey ? { ...it, crop: update(it.crop) } : it,
      ),
    );

  return (
    <div className="mt-8 rounded-lg bg-panel p-5 sm:p-6">
      <h3 className="font-display text-lg font-bold">Add pictures of {name}</h3>
      {room > 0 ? (
        <>
          <label
            onDragOver={(event) => {
              event.preventDefault();
              setIsOver(true);
            }}
            onDragLeave={() => setIsOver(false)}
            onDrop={(event) => {
              event.preventDefault(); // Or the browser would open it.
              setIsOver(false);
              pick([...event.dataTransfer.files]);
            }}
            className={`mt-4 block cursor-pointer rounded-lg border-2 border-dashed p-6 text-center hover:border-accent has-focus-visible:outline-2 has-focus-visible:outline-offset-4 has-focus-visible:outline-fg ${isOver ? "border-accent" : "border-line"}`}
          >
            <input
              ref={inputRef}
              type="file"
              multiple
              accept={PICTURE_TYPES.join()}
              onChange={(event) => {
                pick([...(event.target.files ?? [])]);
                event.target.value = ""; // So the same file can be picked again.
              }}
              className="sr-only"
            />
            <span className="font-semibold">Drop your pictures here</span>
            <span className="block text-sm text-muted">
              or tap to choose, up to {max} at once
            </span>
          </label>
          <p className="mt-3 text-sm text-muted">
            Only add pictures that are OK for everyone to see. Moderators can
            remove them.
          </p>
        </>
      ) : (
        <p className="mt-2 text-muted">
          That&apos;s all {MAX_GALLERY} pictures a character can have. Remove
          one to add another.
        </p>
      )}

      {items.length > 0 && (
        <ul className={`mt-5 ${GALLERY_GRID}`}>
          {items.map((item, index) => (
            <li key={item.key}>
              <div
                className={`relative aspect-[9/14] overflow-hidden rounded-lg bg-white ${item.key === openKey ? "ring-4 ring-accent" : ""}`}
              >
                <Part of={item.picture} area={areaOf(item)} />
              </div>
              <div className="mt-1 flex flex-wrap gap-x-3 text-sm">
                <button
                  type="button"
                  aria-expanded={item.key === openKey}
                  aria-disabled={isBusy}
                  onClick={() =>
                    !isBusy &&
                    setOpenKey(item.key === openKey ? null : item.key)
                  }
                  className="py-1 underline hover:text-accent-ink aria-disabled:opacity-60"
                >
                  Fix crop
                  <span className="sr-only"> of new picture {index + 1}</span>
                </button>
                <button
                  type="button"
                  aria-disabled={isBusy}
                  onClick={() => leaveOut(item)}
                  className="py-1 underline hover:text-accent-ink aria-disabled:opacity-60"
                >
                  Leave out
                  <span className="sr-only"> new picture {index + 1}</span>
                </button>
              </div>
              {item.error && <p className="text-sm">{item.error}</p>}
            </li>
          ))}
        </ul>
      )}
      {open && (
        <div className="mt-6 flex flex-wrap items-start gap-6 border-t border-line pt-6">
          <div className="w-45">
            <CropFrame
              key={open.key}
              ref={frameRef}
              picture={open.picture}
              area={areaOf(open)}
              onChange={change}
              size={CARD_SIZE}
              isDisabled={isBusy}
              label="The picture to crop"
              hintId={hintId}
            />
          </div>
          <div className="min-w-0 flex-1 basis-52">
            <p id={hintId} className="mb-4">
              Drag the picture to move it, or use the arrow keys.
            </p>
            <ZoomSlider
              crop={open.crop}
              onChange={change}
              isDisabled={isBusy}
            />
          </div>
        </div>
      )}
      {items.length > 0 && (
        <button
          type="button"
          aria-disabled={isBusy}
          onClick={add}
          className="mt-5 rounded-md bg-accent px-4 py-2 font-semibold text-ink hover:bg-fg hover:text-page aria-disabled:opacity-60"
        >
          Add {plural(items.length)}
        </button>
      )}
      <p
        ref={messageRef}
        tabIndex={-1}
        role="status"
        className="mt-3 empty:sr-only"
      >
        {message}
      </p>
    </div>
  );
}

/** Returns what's wrong, if anything. */
async function send(
  characterId: number,
  item: Item,
): Promise<string | undefined> {
  const blob = await drawPicture(item.picture, areaOf(item), CARD_SIZE).catch(
    () => null,
  );
  if (!blob) return "We couldn't use that picture. Try another one.";
  const form = new FormData();
  form.set("file", blob);
  const { error } = await addGalleryPicture(characterId, form).catch(() => ({
    error: "We couldn't reach Anistub. Check your connection.",
  }));
  return error;
}

"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useOnLeave } from "./use-on-leave";

const BUTTON =
  "rounded-md bg-accent px-4 py-2 font-semibold text-ink hover:bg-fg hover:text-page disabled:opacity-60";

/** Draws the year as one picture, shows it, and offers to keep or send it. */
export function SavePicture({ year }: { year: number }) {
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState("");
  const [message, setMessage] = useState("");
  const [isPending, startTransition] = useTransition();
  const drawing = useRef<AbortController>(null);
  useOnLeave(() => {
    drawing.current?.abort();
    // Things may be different by the time they come back.
    setFile(null);
    setUrl("");
    setMessage("");
  });
  useEffect(() => () => URL.revokeObjectURL(url), [url]);

  function draw() {
    setMessage("");
    const controller = new AbortController();
    drawing.current = controller;
    startTransition(async () => {
      try {
        const answer = await fetch(`/list/recap/picture?year=${year}`, {
          signal: controller.signal,
        });
        if (answer.status === 429) {
          setMessage("That's enough pictures for today. Try again tomorrow.");
          return;
        }
        if (!answer.ok) throw new Error(`Got a ${answer.status}`);
        const picture = new File([await answer.blob()], `anistub-${year}.png`, {
          type: "image/png",
        });
        if (controller.signal.aborted) return;
        setFile(picture);
        setUrl(URL.createObjectURL(picture));
      } catch {
        if (controller.signal.aborted) return;
        setMessage("The picture didn't work out. Try again in a minute.");
      }
    });
  }

  async function share(picture: File) {
    setMessage("");
    try {
      await navigator.share({ files: [picture] });
    } catch (error) {
      // Closing the menu without picking anything is fine.
      if (error instanceof DOMException && error.name === "AbortError") return;
      setMessage("Sharing didn't work here. Try Download instead.");
    }
  }

  return (
    <div className={file ? "w-full" : ""}>
      {file && url ? (
        <div className="grid justify-items-start gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element -- It only exists in this browser. */}
          <img
            src={url}
            alt={`Your ${year} as a poster: a train with your favorite anime in its windows, over your numbers of the year`}
            width={1440}
            height={1800}
            className="h-auto w-full max-w-md shadow-lg"
          />
          <div className="flex flex-wrap gap-3">
            <a href={url} download={file.name} className={BUTTON}>
              Download
            </a>
            {navigator.canShare?.({ files: [file] }) && (
              <button onClick={() => share(file)} className={BUTTON}>
                Share or save to photos
              </button>
            )}
          </div>
        </div>
      ) : (
        <button disabled={isPending} onClick={draw} className={BUTTON}>
          {isPending ? "Drawing your picture" : "Save as picture"}
        </button>
      )}
      <p role="status" className="mt-2 empty:hidden">
        {message}
      </p>
    </div>
  );
}

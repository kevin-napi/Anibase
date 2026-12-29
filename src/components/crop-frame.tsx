"use client";

import {
  useRef,
  type KeyboardEvent,
  type PointerEvent,
  type RefObject,
} from "react";
import {
  MAX_ZOOM,
  moveCrop,
  PASSPORT_SIZE,
  placeIn,
  type Area,
  type Crop,
} from "@/lib/crop";

/** How far an arrow key moves a picture, as a part of its frame. */
const STEP = 0.04;
const ARROWS: Record<string, [right: number, down: number]> = {
  ArrowLeft: [-STEP, 0],
  ArrowRight: [STEP, 0],
  ArrowUp: [0, -STEP],
  ArrowDown: [0, STEP],
};

type FrameProps = {
  picture: HTMLImageElement;
  /** What it shows now. */
  area: Area;
  onChange: (change: (crop: Crop) => Crop) => void;
  /** The size it's saved in. */
  size?: { width: number; height: number };
  isDisabled?: boolean;
  label: string;
  /** Of the text that says how to move it. */
  hintId: string;
  ref?: RefObject<HTMLDivElement | null>;
};

/** A picture that can be moved around in its frame. */
export function CropFrame({
  picture,
  area,
  onChange,
  size = PASSPORT_SIZE,
  isDisabled = false,
  label,
  hintId,
  ref,
}: FrameProps) {
  /** Where the pointer was while dragging. */
  const lastPoint = useRef<{ x: number; y: number }>(null);

  const move = (right: number, down: number) => {
    if (isDisabled) return;
    onChange((crop) => moveCrop(sizeOf(picture), crop, right, down, size));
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

  return (
    <div
      ref={ref}
      role="application"
      tabIndex={0}
      aria-label={label}
      aria-describedby={hintId}
      onKeyDown={press}
      onPointerDown={(event) => {
        if (event.button !== 0 || !event.isPrimary) return;
        lastPoint.current = { x: event.clientX, y: event.clientY };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={drag}
      style={{ aspectRatio: `${size.width} / ${size.height}` }}
      className="relative cursor-grab touch-none overflow-hidden bg-white select-none active:cursor-grabbing"
    >
      <Part of={picture} area={area} />
    </div>
  );
}

type ZoomProps = {
  crop: Crop;
  onChange: (change: (crop: Crop) => Crop) => void;
  isDisabled?: boolean;
};

export function ZoomSlider({ crop, onChange, isDisabled }: ZoomProps) {
  return (
    <label className="min-w-0 flex-1 basis-48 font-semibold">
      Zoom
      <input
        type="range"
        min={1}
        max={MAX_ZOOM}
        step={0.05}
        value={crop.zoom}
        disabled={isDisabled}
        aria-valuetext={`${Math.round(crop.zoom * 100)}%`}
        onChange={(event) => {
          const zoom = event.target.valueAsNumber;
          onChange((current) => ({ ...current, zoom }));
        }}
        className="zoom-slider mt-1 block w-full"
      />
    </label>
  );
}

export const sizeOf = ({ naturalWidth, naturalHeight }: HTMLImageElement) => ({
  width: naturalWidth,
  height: naturalHeight,
});

/** Shows only this part of a picture, in the box around it. */
export function Part({
  of: picture,
  area,
}: {
  of: HTMLImageElement;
  area: Area;
}) {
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

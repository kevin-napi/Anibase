"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from "react";

type Props = {
  /** What the button is called, with any news: "Notifications, 2 unread". */
  label: string;
  button: ReactNode;
  className: string;
  /** The small window that opens. */
  children: ReactNode;
};

/**
 * A round button in the header that opens a small window. The window hangs from
 * the nearest positioned parent, so that it fits on phones.
 */
export function HeaderMenu({ label, button, className, children }: Props) {
  const [isOpen, setIsOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    if (!isOpen) return;
    const close = () => setIsOpen(false);
    const closeOutside = (event: PointerEvent) => {
      if (!box.current?.contains(event.target as Node)) close();
    };
    document.addEventListener("pointerdown", closeOutside);
    window.addEventListener("popstate", close);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      window.removeEventListener("popstate", close);
    };
  }, [isOpen]);

  function closeWhenLeft(event: FocusEvent) {
    // Safari doesn't focus buttons and links, so nothing isn't somewhere else.
    const next = event.relatedTarget;
    if (next && !box.current?.contains(next)) setIsOpen(false);
  }

  function closeOnEscape(event: KeyboardEvent) {
    if (event.key !== "Escape" || !isOpen) return;
    setIsOpen(false);
    opener.current?.focus();
  }

  function closeOnLink(event: MouseEvent) {
    if ((event.target as Element).closest("a")) setIsOpen(false);
  }

  return (
    <div ref={box} onBlur={closeWhenLeft} onKeyDown={closeOnEscape}>
      <button
        ref={opener}
        type="button"
        aria-label={label}
        aria-expanded={isOpen}
        aria-controls={isOpen ? id : undefined}
        onClick={() => setIsOpen(!isOpen)}
        className={`relative cursor-pointer ${className}`}
      >
        {button}
      </button>
      {isOpen && (
        <div
          id={id}
          onClick={closeOnLink}
          className="absolute top-full right-0 z-20 mt-2.5 max-h-[70vh] max-w-[calc(100vw-2rem)] overflow-y-auto rounded-xl bg-panel p-2 text-fg shadow-[0_4px_0_var(--color-line),0_14px_34px_rgb(15_47_71/0.28)]"
        >
          {children}
        </div>
      )}
    </div>
  );
}

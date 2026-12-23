"use client";

import { useRouter } from "next/navigation";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FocusEvent,
  type MouseEvent,
  type ReactNode,
} from "react";

type Props = {
  /** What the button is called, with any news: "Notifications, 2 unread". */
  label: string;
  button: ReactNode;
  className: string;
  /** Gets the latest when it opens, as the header stays while people browse. */
  isRefreshed?: boolean;
  /** The small window that opens. */
  children: ReactNode;
};

/**
 * A round button in the header that opens a small window. The window hangs from
 * the nearest positioned parent, so that it fits on phones.
 */
export function HeaderMenu({
  label,
  button,
  className,
  isRefreshed = false,
  children,
}: Props) {
  const router = useRouter();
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
    // On the whole page, as focus isn't always in the window.
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      close();
      opener.current?.focus();
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    window.addEventListener("popstate", close);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
      window.removeEventListener("popstate", close);
    };
  }, [isOpen]);

  function closeWhenLeft(event: FocusEvent) {
    // Safari doesn't focus buttons and links, so nothing isn't somewhere else.
    const next = event.relatedTarget;
    if (next && !box.current?.contains(next)) setIsOpen(false);
  }

  function toggle() {
    if (!isOpen && isRefreshed) router.refresh();
    setIsOpen(!isOpen);
  }

  function closeOnLink(event: MouseEvent) {
    if ((event.target as Element).closest("a")) setIsOpen(false);
  }

  return (
    <div ref={box} onBlur={closeWhenLeft}>
      <button
        ref={opener}
        type="button"
        aria-label={label}
        aria-expanded={isOpen}
        aria-controls={isOpen ? id : undefined}
        onClick={toggle}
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

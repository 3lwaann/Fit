"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

const HIDDEN: React.CSSProperties = { visibility: "hidden", top: 0, left: 0 };

/** Places a floating panel by its button and listens to the keyboard while it is open.
 *  It opens under the button, or above it when there is more room there. */
export function usePopover<P extends HTMLElement>({
  open,
  onKey,
  whole,
}: {
  open: boolean;
  onKey: (e: KeyboardEvent) => void;
  /** Never cut or scroll the panel: move it over the button if it has to. For the calendar. */
  whole?: boolean;
}) {
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<P>(null);
  const [box, setBox] = useState(HIDDEN);

  const place = useCallback(() => {
    if (!button.current || !panel.current) return;
    const r = button.current.getBoundingClientRect();
    const p = panel.current;
    const width = whole ? p.offsetWidth : Math.min(Math.max(r.width, p.offsetWidth), window.innerWidth - 16);
    const below = window.innerHeight - r.bottom - 14;
    const above = r.top - 14;
    const up = p.scrollHeight > below && above > below;
    const maxHeight = whole ? window.innerHeight - 16 : Math.min(380, up ? above : below);
    const height = Math.min(p.scrollHeight + 2, maxHeight);
    const top = up ? r.top - 6 - height : r.bottom + 6;
    setBox({
      top: whole ? Math.max(8, Math.min(top, window.innerHeight - height - 8)) : top,
      left: Math.max(8, Math.min(r.left, window.innerWidth - width - 8)),
      minWidth: width,
      maxHeight,
    });
  }, [whole]);
  useLayoutEffect(() => {
    if (open) place();
    else setBox(HIDDEN);
  }, [open, place]);

  const keys = useRef(onKey);
  keys.current = onKey;
  useEffect(() => {
    if (!open) return;
    // Heard before anything else on the page, so Escape closes the panel and not the window behind it.
    const key = (e: KeyboardEvent) => keys.current(e);
    // The page can still be gliding when the panel opens, so it follows its button.
    const follow = (e: Event) => !panel.current?.contains(e.target as Node) && place();
    window.addEventListener("keydown", key, true);
    window.addEventListener("scroll", follow, true);
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("scroll", follow, true);
      window.removeEventListener("resize", place);
    };
  }, [open, place]);

  return { button, panel, box };
}

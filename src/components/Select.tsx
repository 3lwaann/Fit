"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";

type Option<T extends string> = T | { value: T; label: string };

/** The dot takes the text color of the status, so pill and menu always match. */
function Dot({ style }: { style?: string }) {
  const color = style?.match(/(?:^|\s)(text-\S+)/)?.[1];
  if (!color) return null;
  return <span className={`h-2 w-2 shrink-0 rounded-full bg-current ${color.includes("slate") ? "text-slate-300" : color}`} aria-hidden />;
}

/** Our own dropdown, used in place of the browser's so the open list matches the rest of the app.
 *  Focus stays on the button; arrows, Home, End, Enter, Escape and typing a word all work. */
export function Select<T extends string>({
  value,
  options,
  onChange,
  styles,
  pill,
  id,
  className = "",
  "aria-label": label,
}: {
  value: T;
  options: readonly Option<T>[];
  onChange: (v: T) => void;
  /** Colors per value: a dot in the menu, and the whole button when it is a pill. */
  styles?: Partial<Record<T, string>>;
  pill?: boolean;
  id?: string;
  className?: string;
  "aria-label"?: string;
}) {
  const items = options.map((o) => (typeof o === "string" ? { value: o, label: o as string } : o));
  const picked = items.findIndex((o) => o.value === value);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [box, setBox] = useState<React.CSSProperties>({ visibility: "hidden", top: 0, left: 0 });
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLUListElement>(null);
  const typed = useRef({ text: "", at: 0 });
  const list = useId();

  const show = () => {
    setActive(Math.max(0, picked));
    setBox({ visibility: "hidden", top: 0, left: 0 });
    setOpen(true);
  };
  const pick = (v: T) => {
    setOpen(false);
    if (v !== value) onChange(v);
  };

  // Under the button, or above it when there is more room there.
  const place = useCallback(() => {
    if (!button.current || !menu.current) return;
    const r = button.current.getBoundingClientRect();
    const m = menu.current;
    const width = Math.min(Math.max(r.width, m.offsetWidth), window.innerWidth - 16);
    const below = window.innerHeight - r.bottom - 14;
    const above = r.top - 14;
    const up = m.scrollHeight > below && above > below;
    const maxHeight = Math.min(380, up ? above : below);
    const height = Math.min(m.scrollHeight + 2, maxHeight);
    setBox({ top: up ? r.top - 6 - height : r.bottom + 6, left: Math.max(8, Math.min(r.left, window.innerWidth - width - 8)), minWidth: width, maxHeight });
  }, []);
  useLayoutEffect(() => {
    if (open) place();
  }, [open, place]);

  useEffect(() => {
    if (open) menu.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [open, active, box.maxHeight]);

  // Heard before anything else on the page, so Escape closes the menu and not the window behind it.
  const onKey = useRef<(e: KeyboardEvent) => void>(() => {});
  onKey.current = (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const last = items.length - 1;
    if (e.key === "Tab") return setOpen(false);
    e.stopPropagation();
    e.preventDefault();
    if (e.key === "Escape") setOpen(false);
    else if (e.key === "ArrowDown") setActive(Math.min(last, active + 1));
    else if (e.key === "ArrowUp") setActive(Math.max(0, active - 1));
    else if (e.key === "Home") setActive(0);
    else if (e.key === "End") setActive(last);
    else if (e.key === "Enter" || (e.key === " " && Date.now() - typed.current.at > 700)) pick(items[active].value);
    else if (e.key.length === 1) {
      const text = (Date.now() - typed.current.at > 700 ? "" : typed.current.text) + e.key.toLowerCase();
      typed.current = { text, at: Date.now() };
      const hit = items.findIndex((o) => o.label.toLowerCase().startsWith(text));
      if (hit >= 0) setActive(hit);
    }
  };
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => onKey.current(e);
    // The page can still be gliding when the menu opens, so it follows its button.
    const follow = (e: Event) => !menu.current?.contains(e.target as Node) && place();
    window.addEventListener("keydown", key, true);
    window.addEventListener("scroll", follow, true);
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("scroll", follow, true);
      window.removeEventListener("resize", place);
    };
  }, [open, place]);

  return (
    <>
      <button
        ref={button}
        id={id}
        type="button"
        role="combobox"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? list : undefined}
        aria-activedescendant={open ? `${list}-${active}` : undefined}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={(e) => {
          if (open || (e.key !== "ArrowDown" && e.key !== "ArrowUp")) return;
          e.preventDefault();
          show();
        }}
        className={
          pill
            ? `inline-flex max-w-full items-center gap-1.5 rounded-full py-1 pl-3 pr-2 text-xs font-semibold transition hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${styles?.[value] ?? ""} ${className}`
            : `input inline-flex items-center gap-2 text-left ${open ? "border-brand-400 ring-2 ring-brand-100" : ""} ${className}`
        }
      >
        {!pill && <Dot style={styles?.[value]} />}
        <span className="min-w-0 flex-1 truncate">{items[picked]?.label ?? value}</span>
        <ChevronDown className={`shrink-0 transition-transform duration-200 ${pill ? "h-3 w-3 opacity-70" : "h-4 w-4 text-slate-500"} ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>
      {open &&
        createPortal(
          // React passes clicks in here up to the row or window that holds the button. They stop here.
          <div onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
            <div className="fixed inset-0 z-[60]" onClick={() => setOpen(false)} />
            <ul
              ref={menu}
              id={list}
              role="listbox"
              aria-label={label}
              style={box}
              className="fixed z-[61] max-w-[calc(100vw-1rem)] animate-fade-in overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-1.5 shadow-lift"
            >
              {items.map((o, i) => (
                <li
                  key={o.value}
                  id={`${list}-${i}`}
                  role="option"
                  aria-selected={i === picked}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseMove={() => i !== active && setActive(i)}
                  onClick={() => pick(o.value)}
                  className={`flex cursor-pointer select-none items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm sm:py-2 ${i === active ? "bg-brand-50" : ""} ${i === picked ? "font-semibold text-brand-600" : "text-slate-900"}`}
                >
                  <Dot style={styles?.[o.value]} />
                  <span className="min-w-0 flex-1">{o.label}</span>
                  <Check className={`h-4 w-4 shrink-0 text-brand-600 ${i === picked ? "" : "invisible"}`} aria-hidden />
                </li>
              ))}
            </ul>
          </div>,
          document.body,
        )}
    </>
  );
}

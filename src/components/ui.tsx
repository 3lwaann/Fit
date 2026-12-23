"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, AlertCircle, X } from "lucide-react";

// ─── Logo ───────────────────────────────────────────────────────────────────

export function Logo({ size = 32 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-2">
      <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
        <rect width="32" height="32" rx="8" fill="#9d174d" />
        <path d="M18.5 8.5v10a4.75 4.75 0 0 1-9.5 0" fill="none" stroke="white" strokeWidth="3.2" strokeLinecap="round" />
        <circle cx="23.5" cy="8.5" r="2.3" fill="#fbcfe8" />
      </svg>
      <span className="font-display text-lg font-bold tracking-[-0.03em] text-slate-900">JobTrak</span>
    </span>
  );
}

// ─── Page header ────────────────────────────────────────────────────────────

export function PageHeader({
  title,
  subtitle,
  actions,
  eyebrow,
}: {
  title: React.ReactNode;
  subtitle?: string;
  actions?: React.ReactNode;
  eyebrow?: React.ReactNode;
  icon?: React.ComponentType<{ className?: string }>;
}) {
  return (
    // One left edge for label, title and content. A hairline closes the header.
    <header className="mb-5 flex animate-fade-up flex-wrap items-end justify-between gap-x-6 gap-y-4 border-b border-slate-200 pb-5 md:mb-5 md:pb-5">
      <div className="min-w-0">
        {eyebrow && <div className="kicker mb-2">{eyebrow}</div>}
        <h1 className="animate-reveal font-display text-3xl font-semibold tracking-[-0.035em] text-slate-900 md:text-4xl">{title}</h1>
        {subtitle && <p className="mt-2 hidden max-w-[60ch] text-sm leading-relaxed text-slate-500 sm:block">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

// ─── Empty state ────────────────────────────────────────────────────────────

export function EmptyState({
  icon: Icon,
  title,
  text,
  action,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  text: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="card flex flex-col items-center px-6 py-14 text-center">
      <div className="mb-4 rounded-2xl bg-slate-100 p-4 text-slate-500">
        <Icon className="h-7 w-7" />
      </div>
      <h3 className="text-base font-semibold text-slate-900">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-slate-500">{text}</p>
      {action && <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}

// ─── Segmented control ──────────────────────────────────────────────────────

export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="inline-flex rounded-full bg-slate-900/[0.06] p-1" role="tablist">
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={`rounded-full px-3 py-1 text-sm font-semibold transition ${
            value === o.value ? "bg-brand-600 text-white shadow-sm" : "text-slate-500 hover:text-slate-900"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

// ─── Modal ──────────────────────────────────────────────────────────────────

export function Modal({
  open,
  title,
  onClose,
  children,
  wide,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  // Drag the sheet down to close it (phones). Dragging up meets rubber-band resistance.
  const [dy, setDy] = useState(0);
  const start = useRef<number | null>(null);
  const onDown = (e: React.PointerEvent) => {
    start.current = e.clientY;
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    if (start.current === null) return;
    const d = e.clientY - start.current;
    setDy(d > 0 ? d : -Math.sqrt(-d) * 2);
  };
  const onUp = () => {
    if (start.current === null) return;
    start.current = null;
    if (dy > 90) onClose();
    setDy(0);
  };
  useEffect(() => {
    if (!open) setDy(0);
  }, [open]);

  if (!open) return null;
  const dragging = start.current !== null;
  // On the body itself, so no card or bar on the page can end up on top of it.
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal aria-label={title}>
      <div
        className="absolute inset-0 animate-[fade-up_0.2s_ease-out_both] bg-slate-950/40 backdrop-blur-sm"
        style={{ opacity: dy > 0 ? Math.max(0.3, 1 - dy / 400) : 1 }}
        onClick={onClose}
      />
      <div
        className={`relative flex max-h-[88vh] w-full animate-sheet-up flex-col overflow-hidden rounded-t-2xl bg-white shadow-lift sm:animate-pop-in sm:rounded-2xl ${
          wide ? "sm:max-w-2xl" : "sm:max-w-md"
        }`}
        style={{
          transform: dy ? `translateY(${dy}px)` : undefined,
          transition: dragging ? "none" : "transform 0.3s cubic-bezier(0.32,0.72,0,1)",
        }}
      >
        <div
          className="flex shrink-0 cursor-grab touch-none justify-center pb-2 pt-3 sm:hidden"
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          aria-hidden
        >
          <div className="h-1 w-10 rounded-full bg-slate-300" />
        </div>
        <div className="flex shrink-0 items-center justify-between gap-3 px-4 pb-3 pt-1 sm:px-6 sm:pb-4 sm:pt-5">
          <h2 className="truncate text-xl font-semibold tracking-[-0.02em] text-slate-900 sm:text-lg">{title}</h2>
          <button className="btn-ghost tap -mr-2" onClick={onClose} aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>
        {/* Only this part scrolls, so the title and close button stay, and the scrollbar stays off the round corners. */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-1 sm:mb-4 sm:px-6 sm:pb-2">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

/** Crossfade between two icons with a short blur, e.g. a copy icon turning into a check. */
export function SwapIcon({ on, a, b }: { on: boolean; a: React.ReactNode; b: React.ReactNode }) {
  const base = "col-start-1 row-start-1 transition-all duration-200 ease-out";
  return (
    <span className="inline-grid place-items-center">
      <span className={`${base} ${on ? "scale-50 opacity-0 blur-[3px]" : "scale-100 opacity-100 blur-0"}`}>{a}</span>
      <span className={`${base} ${on ? "scale-100 opacity-100 blur-0" : "scale-50 opacity-0 blur-[3px]"}`}>{b}</span>
    </span>
  );
}

// ─── Toasts ─────────────────────────────────────────────────────────────────

type Toast = { id: number; text: string; error?: boolean };
const ToastCtx = createContext<(text: string, error?: boolean) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const show = useCallback((text: string, error?: boolean) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, text, error }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), error ? 6000 : 3500);
  }, []);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex flex-col items-center gap-2 px-4" aria-live="polite">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto flex max-w-md items-center gap-3 rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white shadow-lift ${t.error ? "animate-shake" : "animate-pop-in"}`}
          >
            {t.error ? <AlertCircle className="h-3.5 w-3.5 shrink-0 text-red-300" /> : <CheckCircle2 className="h-3.5 w-3.5 shrink-0 animate-check-pop text-emerald-300 [animation-delay:120ms]" />}
            {t.text}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

// ─── Small helpers ──────────────────────────────────────────────────────────

/** Company initial in a soft square. */
export function Initial({ name }: { name: string }) {
  return (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xs font-semibold uppercase text-slate-500">
      {(name.trim()[0] ?? "?").toUpperCase()}
    </span>
  );
}

export function Spinner({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return <span className={`${className} inline-block animate-spin rounded-full border-2 border-current border-r-transparent`} aria-hidden />;
}

export function LoadingBlock() {
  return (
    <div className="space-y-4">
      <div className="h-8 w-48 animate-pulse rounded-lg bg-slate-100" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-28 animate-pulse rounded-2xl bg-slate-100" />
        ))}
      </div>
      <div className="h-64 animate-pulse rounded-2xl bg-slate-100" />
    </div>
  );
}

/** Shows a PDF inline where the browser can (desktop), else an "Open PDF" button (most phones). */
export function PdfFrame({ src, title, className = "" }: { src: string; title: string; className?: string }) {
  const [inline, setInline] = useState(true);
  useEffect(() => {
    setInline((navigator as Navigator & { pdfViewerEnabled?: boolean }).pdfViewerEnabled !== false);
  }, []);
  if (!inline) {
    return (
      <div className="flex flex-col items-center rounded-xl border border-slate-100 bg-slate-50 px-6 py-12 text-center">
        <p className="text-sm text-slate-500">Your browser opens PDFs in a new tab.</p>
        <a href={src} target="_blank" rel="noopener noreferrer" className="btn-primary mt-3">
          Open PDF
        </a>
      </div>
    );
  }
  return <iframe src={src} title={title} className={`w-full rounded-xl border border-slate-100 bg-slate-50 ${className}`} />;
}

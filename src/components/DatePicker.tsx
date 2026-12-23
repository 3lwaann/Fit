"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { addDays } from "@/lib/board";
import { addMonths, monthDays } from "@/lib/calendar";
import { usePopover } from "@/lib/usePopover";
import { today as todayFn } from "./JobForm";

const say = (d: string, o: Intl.DateTimeFormatOptions) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-US", { ...o, timeZone: "UTC" });
const WEEK = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Our own date field, used in place of the browser's. Focus stays on the button:
 *  arrows move by day and week, Page Up and Page Down by month, Enter picks, Delete clears. */
export function DatePicker({ id, value, onChange, disabled, className = "" }: { id?: string; value: string | null; onChange: (v: string | null) => void; disabled?: boolean; className?: string }) {
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(value || todayFn()); // the day the keyboard is on; its month is the one shown
  const [months, setMonths] = useState(false);
  const today = todayFn();
  const month = at.slice(0, 7);

  const show = () => {
    setAt(value || today);
    setMonths(false);
    setOpen(true);
  };
  const pick = (d: string | null) => {
    setOpen(false);
    if (d !== (value || null)) onChange(d);
  };
  const move = (n: number) => setAt(addMonths(at, months ? n * 12 : n));

  const { button, panel, box } = usePopover<HTMLDivElement>({
    open,
    whole: true,
    onKey: (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "Tab") return setOpen(false);
      e.stopPropagation();
      e.preventDefault();
      const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: months ? -3 : -7, ArrowDown: months ? 3 : 7 }[e.key];
      if (step) setAt(months ? addMonths(at, step) : addDays(at, step));
      else if (e.key === "PageUp") move(-1);
      else if (e.key === "PageDown") move(1);
      else if (e.key === "Escape") setOpen(false);
      else if (e.key === "Delete" || e.key === "Backspace") pick(null);
      else if (e.key === "Enter" || e.key === " ") {
        if (months) setMonths(false);
        else pick(at);
      }
    },
  });

  const arrow = "flex h-9 w-9 items-center justify-center rounded-full text-slate-500 transition hover:bg-brand-50 hover:text-brand-600";
  return (
    <>
      <button
        ref={button}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? `${id}-calendar` : undefined}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={(e) => {
          if (open || e.key !== "ArrowDown") return;
          e.preventDefault();
          show();
        }}
        className={`input inline-flex items-center gap-2 text-left disabled:cursor-not-allowed disabled:opacity-50 ${open ? "border-brand-400 ring-2 ring-brand-100" : ""} ${className}`}
      >
        <span className={`min-w-0 flex-1 truncate ${value ? "" : "text-slate-400"}`}>{value ? say(value, { month: "short", day: "numeric", year: "numeric" }) : "Pick a date"}</span>
        <CalendarDays className="h-4 w-4 shrink-0 text-slate-500" aria-hidden />
      </button>
      {open &&
        createPortal(
          // React passes clicks in here up to the row or window that holds the button. They stop here.
          <div onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
            <div className="fixed inset-0 z-[60]" onClick={() => setOpen(false)} />
            <div
              ref={panel}
              id={`${id}-calendar`}
              role="dialog"
              aria-label="Pick a date"
              style={box}
              onMouseDown={(e) => e.preventDefault()}
              className="fixed z-[61] w-[19rem] animate-fade-in select-none overflow-y-auto rounded-2xl border border-slate-200 bg-white p-3 shadow-lift"
            >
              <div className="flex items-center justify-between">
                <button type="button" tabIndex={-1} className={arrow} aria-label={months ? "Year before" : "Month before"} onClick={() => move(-1)}>
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button type="button" tabIndex={-1} className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-sm font-semibold text-slate-900 transition hover:bg-brand-50" aria-expanded={months} onClick={() => setMonths(!months)}>
                  {months ? at.slice(0, 4) : say(at, { month: "long", year: "numeric" })}
                  <ChevronDown className={`h-3.5 w-3.5 text-slate-500 transition-transform ${months ? "rotate-180" : ""}`} aria-hidden />
                </button>
                <button type="button" tabIndex={-1} className={arrow} aria-label={months ? "Year after" : "Month after"} onClick={() => move(1)}>
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              {/* Both views are the same height, so nothing jumps. */}
              <div className="mt-1 h-[16.5rem]">
                {months ? (
                  <div className="grid h-full grid-cols-3 gap-1 py-2">
                    {MONTHS.map((name, i) => {
                      const m = `${at.slice(0, 4)}-${String(i + 1).padStart(2, "0")}`;
                      const on = value?.startsWith(m);
                      return (
                        <button
                          key={m}
                          type="button"
                          tabIndex={-1}
                          className={`rounded-xl text-sm transition ${on ? "bg-brand-600 font-semibold text-white" : month === m ? "bg-brand-50 font-semibold text-brand-600" : "text-slate-900 hover:bg-brand-50"}`}
                          onClick={() => {
                            setAt(addMonths(at, i + 1 - Number(at.slice(5, 7))));
                            setMonths(false);
                          }}
                        >
                          {name}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-7 pb-1" aria-hidden>
                      {WEEK.map((w) => (
                        <span key={w} className="py-1 text-center text-xs text-slate-500">{w}</span>
                      ))}
                    </div>
                    <div className="grid grid-cols-7">
                      {monthDays(month).map((d) => {
                        const on = d === value;
                        return (
                          <button
                            key={d}
                            type="button"
                            tabIndex={-1}
                            aria-label={say(d, { weekday: "long", month: "long", day: "numeric", year: "numeric" })}
                            aria-pressed={on}
                            aria-current={d === today ? "date" : undefined}
                            onClick={() => pick(d)}
                            className={`mx-auto flex h-[2.375rem] w-[2.375rem] items-center justify-center rounded-full text-sm tabular-nums transition ${
                              on
                                ? "bg-brand-600 font-semibold text-white"
                                : `hover:bg-brand-50 ${d === today ? "font-semibold text-brand-600 ring-1 ring-inset ring-brand-300" : d.startsWith(month) ? "text-slate-900" : "text-slate-400"} ${d === at ? "bg-brand-50" : ""}`
                            }`}
                          >
                            {Number(d.slice(8))}
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>

              <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-2">
                <button type="button" tabIndex={-1} className="btn-ghost px-3 py-1.5 text-sm" disabled={!value} onClick={() => pick(null)}>Clear</button>
                <button type="button" tabIndex={-1} className="btn-ghost px-3 py-1.5 text-sm font-semibold text-brand-600" onClick={() => pick(today)}>Today</button>
              </div>
              <span className="sr-only" aria-live="polite">{say(at, { weekday: "long", month: "long", day: "numeric", year: "numeric" })}</span>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

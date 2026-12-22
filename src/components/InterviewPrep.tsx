"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Copy, Mic, Shuffle } from "lucide-react";
import { buildPrep, prepText, type PrepNotes, type PrepQuestion } from "@/lib/prep";
import type { SavedAnalysis } from "@/lib/types";
import { LoadingBlock, Modal, SwapIcon } from "./ui";

const STATE = {
  shown: { dot: "bg-emerald-500", text: "text-emerald-700", label: "On your CV" },
  close: { dot: "bg-amber-400", text: "text-amber-700", label: "Partly on your CV" },
  none: { dot: "bg-red-500", text: "text-red-700", label: "Not on your CV" },
} as const;
const PARTS: { kind: PrepQuestion["kind"]; title: (family: string) => string }[] = [
  { kind: "job", title: () => "From this job post" },
  { kind: "work", title: (f) => `Often asked in ${f.toLowerCase().replace(/\b(ai|it|bi|hr)\b/g, (x) => x.toUpperCase())}` },
  { kind: "common", title: () => "Asked almost everywhere" },
];

/** Everything to get ready for one interview: likely questions with the person's own proof, and room for notes. */
export function InterviewPrep({ analysis, resume, value, onChange }: { analysis: SavedAnalysis; resume: string; value: PrepNotes; onChange: (n: PrepNotes) => void }) {
  const { report, job_title: title, company, jd_text: jdText } = analysis;
  const prep = useMemo(() => (resume ? buildPrep({ resume, report, title, company, jdText }) : null), [resume, report, title, company, jdText]);
  const [open, setOpen] = useState<string | null>(null);
  const [practice, setPractice] = useState(false);
  const [copied, setCopied] = useState(false);
  if (!prep) return <LoadingBlock />;

  const isReady = new Set(value.ready);
  const done = prep.questions.filter((q) => isReady.has(q.id)).length;
  const note = (id: string, text: string) => onChange({ ...value, notes: { ...value.notes, [id]: text } });
  const toggle = (id: string) => onChange({ ...value, ready: isReady.has(id) ? value.ready.filter((x) => x !== id) : [...value.ready, id] });

  return (
    <div className="space-y-8">
      <div>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="figure text-xl">
              {done} of {prep.questions.length}
            </div>
            <p className="text-sm text-slate-500">questions ready.</p>
          </div>
          <div className="flex gap-2">
            <button
              className="btn-secondary px-3 py-2 text-xs"
              onClick={() =>
                navigator.clipboard.writeText(prepText(prep, value, title, company)).then(() => {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1600);
                })
              }
            >
              <SwapIcon on={copied} a={<Copy className="h-3.5 w-3.5" />} b={<Check className="h-3.5 w-3.5 text-brand-600" />} />
              {copied ? "Copied" : "Copy all"}
            </button>
            <button className="btn-primary px-3 py-2 text-xs" onClick={() => setPractice(true)}>
              <Mic className="h-3.5 w-3.5" /> Practice
            </button>
          </div>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100" aria-hidden>
          <div className="h-full rounded-full bg-emerald-600 transition-all" style={{ width: `${(done / Math.max(1, prep.questions.length)) * 100}%` }} />
        </div>
      </div>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:gap-12">
        <div className="order-2 space-y-8 lg:order-1">
          {PARTS.map(({ kind, title: heading }) => {
            const list = prep.questions.filter((q) => q.kind === kind);
            if (!list.length) return null;
            return (
              <section key={kind}>
                <h3 className="mb-3">{heading(prep.family)}</h3>
                <ul className="divide-y divide-slate-100 border-y border-slate-100">
                  {list.map((q) => (
                    <Question key={q.id} q={q} open={open === q.id} onOpen={() => setOpen(open === q.id ? null : q.id)} note={value.notes[q.id] ?? ""} onNote={(t) => note(q.id, t)} ready={isReady.has(q.id)} onReady={() => toggle(q.id)} />
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
        <div className="order-1 space-y-8 lg:order-2">
          <section>
            <h3 className="mb-3">Tell me about yourself</h3>
            <ol className="divide-y divide-slate-100 border-y border-slate-100">
              {prep.intro.map((p, i) => (
                <li key={i} className="grid gap-x-4 py-3 text-sm sm:grid-cols-[8rem_1fr] lg:grid-cols-1 xl:grid-cols-[8rem_1fr]">
                  <span className="font-semibold text-slate-900">{p.label}</span>
                  <span className="text-slate-500">{p.text}</span>
                </li>
              ))}
            </ol>
            <p className="mt-2 text-xs text-slate-500">Say it in your own words, in about one minute.</p>
          </section>

          {prep.numbers.length > 0 && (
            <section>
              <h3>Numbers to know by heart</h3>
              <p className="mb-3 mt-1 text-sm text-slate-500">They&apos;re on your CV, so expect &ldquo;how did you get that?&rdquo;</p>
              <ul className="divide-y divide-slate-100 border-y border-slate-100">
                {prep.numbers.map((n) => (
                  <li key={n.line} className="py-3 text-sm">
                      <div className="text-slate-900">{withNumbers(n.line, n.numbers)}</div>
                      <div className="text-xs text-slate-500">{n.where}</div>
                    </li>
                ))}
              </ul>
            </section>
          )}

          <section>
            <h3 className="mb-3">Questions to ask them</h3>
            <ul className="divide-y divide-slate-100 border-y border-slate-100 text-sm text-slate-900">
              {prep.back.map((b) => (
                <li key={b} className="py-3">
                  {b}
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>

      <Modal open={practice} title="Practice" onClose={() => setPractice(false)}>
        <Practice questions={prep.questions} notes={value.notes} ready={isReady} onReady={toggle} />
      </Modal>
    </div>
  );
}

/** The line with its numbers in bold. */
function withNumbers(line: string, numbers: string[]) {
  const out: React.ReactNode[] = [];
  let rest = line;
  for (const n of numbers) {
    const i = rest.indexOf(n);
    if (i < 0) continue;
    out.push(rest.slice(0, i), <b key={out.length} className="font-semibold text-brand-600">{n}</b>);
    rest = rest.slice(i + n.length);
  }
  return [...out, rest];
}

function Question({ q, open, onOpen, note, onNote, ready, onReady }: { q: PrepQuestion; open: boolean; onOpen: () => void; note: string; onNote: (t: string) => void; ready: boolean; onReady: () => void }) {
  const s = q.state && STATE[q.state];
  return (
    <li>
      <button className="flex min-h-[44px] w-full items-start gap-3 py-3 text-left text-sm" onClick={onOpen} aria-expanded={open}>
        <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${ready ? "bg-emerald-50 text-emerald-700" : ""}`}>
          {ready ? <Check className="h-3.5 w-3.5" aria-label="Ready" /> : <span className={`h-2 w-2 rounded-full ${s?.dot ?? "bg-slate-300"}`} title={s?.label} />}
        </span>
        <span className={`min-w-0 flex-1 ${open ? "font-semibold text-slate-900" : "text-slate-900"}`}>{q.text}</span>
        <ChevronDown className={`mt-0.5 h-4 w-4 shrink-0 text-slate-500 transition ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>
      {open && (
        <div className="animate-fade-up space-y-4 pb-5 pl-8 text-sm">
          {q.ask && (
            <p className="text-xs text-slate-500">
              The post asks for &ldquo;{q.ask}&rdquo;{q.must ? ", a must-have" : ""}. {s && <span className={`font-semibold ${s.text}`}>{s.label}.</span>}
            </p>
          )}
          {q.proof && (
            <div className="border-l-2 border-brand-300 pl-3">
              <div className="text-slate-900">{q.proof.line}</div>
              {q.proof.where && <div className="text-xs text-slate-500">{q.proof.where}</div>}
            </div>
          )}
          <p className="text-slate-500">{q.tip}</p>
          <div>
            <label className="label text-xs" htmlFor={`n-${q.id}`}>
              Your answer, in a few words
            </label>
            <textarea id={`n-${q.id}`} className="textarea min-h-[84px]" value={note} onChange={(e) => onNote(e.target.value)} placeholder="What happened, what you did, how it ended" />
          </div>
          <button className={ready ? "btn-ghost -ml-3 text-xs" : "btn-secondary px-3 py-2 text-xs"} onClick={onReady}>
            <Check className="h-3.5 w-3.5" /> {ready ? "Not ready yet" : "I'm ready for this one"}
          </button>
        </div>
      )}
    </li>
  );
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** One question at a time with a running clock. Questions that aren't ready come first. */
function Practice({ questions, notes, ready, onReady }: { questions: PrepQuestion[]; notes: Record<string, string>; ready: Set<string>; onReady: (id: string) => void }) {
  // The order is set once when it opens, so marking a question as ready doesn't move the list.
  const [order] = useState(() => [...questions.filter((q) => !ready.has(q.id)), ...questions.filter((q) => ready.has(q.id))]);
  const [at, setAt] = useState(0);
  const [sec, setSec] = useState(0);
  const [help, setHelp] = useState(false);
  const began = useRef(Date.now());
  const q = order[at % order.length];
  useEffect(() => {
    began.current = Date.now();
    setSec(0);
    setHelp(false);
    const t = setInterval(() => setSec(Math.floor((Date.now() - began.current) / 1000)), 500);
    return () => clearInterval(t);
  }, [at]);
  const own = notes[q.id]?.trim();
  return (
    <div>
      <div className="flex items-center justify-between text-xs text-slate-500">
        <span>
          {(at % order.length) + 1} of {order.length}
        </span>
        <span className={`font-mono text-sm tabular-nums ${sec > 120 ? "font-semibold text-amber-700" : ""}`} aria-label="Time spent">
          {clock(sec)}
        </span>
      </div>
      <p className="mt-4 min-h-[96px] font-display text-xl font-semibold leading-snug text-slate-900" aria-live="polite">
        {q.text}
      </p>
      <p className="mt-2 text-sm text-slate-500">{sec > 120 ? "That's over two minutes. Try to finish." : "Answer out loud. Aim for one to two minutes."}</p>
      {help ? (
        <div className="mt-4 whitespace-pre-line border-l-2 border-brand-300 pl-3 text-sm text-slate-900">{own || (q.proof ? `${q.proof.line}${q.proof.where ? `\n${q.proof.where}` : ""}` : q.tip)}</div>
      ) : (
        <button className="tap mt-4 text-sm font-semibold text-brand-600 hover:text-brand-800" onClick={() => setHelp(true)}>
          {own ? "Show my notes" : "Give me a hint"}
        </button>
      )}
      <div className="mt-6 grid grid-cols-2 gap-2">
        <button className="btn-secondary" onClick={() => setAt((n) => n + 1)}>
          <Shuffle className="h-3.5 w-3.5" /> Next one
        </button>
        <button
          className="btn-primary"
          onClick={() => {
            if (!ready.has(q.id)) onReady(q.id);
            setAt((n) => n + 1);
          }}
        >
          <Check className="h-3.5 w-3.5" /> That went well
        </button>
      </div>
    </div>
  );
}

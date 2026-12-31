"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Check, ChevronDown, CircleDashed, Minus, Pencil, Plus, RotateCcw, Sparkles } from "lucide-react";
import { Select } from "@/components/Select";
import { Segmented, Spinner } from "./ui";
import { FAMILIES } from "@/lib/library/roles";
import type { Tailor } from "@/lib/useTailor";
import { saveAiPrefs } from "@/lib/db";
import type { LineHow } from "@/lib/polish";
import type { AiPrefs, Tone } from "@/lib/writing";
import type { Plan, PlanAsk, PlanBullet, PlanEntry, PlanSection, TailorState, Wording } from "@/lib/tailor";

type Change = Tailor["change"];
type Rewrite = Tailor["rewriteLine"];

/** The nearest box around an element that scrolls by itself, or null when the whole page scrolls. */
function scrollBox(el: HTMLElement | null): HTMLElement | null {
  let box = el?.parentElement ?? null;
  while (box && !(box.scrollHeight > box.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
  return !box || box === document.documentElement || box === document.body ? null : box;
}

/** Room for the bar that stays on top. */
const BAR = 76;
/** Closing a long part above can push the one just opened out of sight. This brings its title back, and only then. */
function keepInView(el: HTMLElement | null) {
  if (!el) return;
  const box = scrollBox(el);
  const gap = el.getBoundingClientRect().top - (box?.getBoundingClientRect().top ?? 0) - BAR;
  if (gap < 0) (box ?? window).scrollBy({ top: gap });
}

/** Scrolls inside the panel when it has its own scrollbar, so the page next to it stays put. */
function bring(el: HTMLElement | null) {
  const box = scrollBox(el);
  if (!el || !box) return el?.scrollIntoView({ block: "center", behavior: "smooth" });
  box.scrollTo({ top: box.scrollTop + el.getBoundingClientRect().top - box.getBoundingClientRect().top - box.clientHeight / 4, behavior: "smooth" });
}

type View = "content" | "match" | "style";

/** Every part of the tailored CV, open to change. The page next to it follows at once. */
export function Customize({ t, focus, onSee, prefs, onPrefs }: { t: Tailor; focus: { id: string; n: number } | null; onSee: () => void; prefs: AiPrefs; onPrefs: (p: AiPrefs) => void }) {
  const { plan, state, change } = t;
  const [view, setView] = useState<View>("content");
  /** One part is open at a time, so the list of parts stays in sight. */
  const [open, setOpen] = useState<string | null>("summary");
  /** The line that was just clicked on the page. Forgotten as soon as the person moves on. */
  const [live, setLive] = useState<typeof focus>(null);
  const root = useRef<HTMLDivElement>(null);
  const sections = plan?.sections;
  useEffect(() => {
    if (!focus || !sections) return;
    const home = sections.find((s) => s.id === focus.id || s.entries.some((e) => e.id === focus.id || e.bullets.some((b) => b.id === focus.id)));
    setView("content");
    setOpen(home?.id ?? focus.id);
    setLive(focus);
    // Only a new click counts, not every rebuild of the plan.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus]);

  if (!plan || !state) return null;
  const turn = (id: string, on: boolean) => change({ on: { ...state.on, [id]: on } });

  if (state.edited)
    return (
      <div className="note note-warn">
        <p className="font-semibold">You edited the text by hand.</p>
        <p className="mt-1">Building the CV from your choices again replaces those edits.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button className="btn-secondary" onClick={() => change({})}>
            <RotateCcw className="h-3.5 w-3.5" /> Build it again
          </button>
          <button className="btn-ghost lg:hidden" onClick={onSee}>
            Keep my edits
          </button>
        </div>
      </div>
    );

  const part = (id: string) => ({
    open: open === id,
    force: live?.id === id ? live.n : 0,
    onToggle: () => {
      setLive(null);
      setOpen(open === id ? null : id);
    },
  });
  const views: { value: View; label: string; note?: string }[] = [
    { value: "content", label: "Content" },
    { value: "match", label: "Match", note: plan.asks.length ? `${plan.asks.filter((a) => a.state === "shown").length}/${plan.asks.length}` : undefined },
    { value: "style", label: "Style" },
  ];

  return (
    <div ref={root}>
      <div className="z-10 bg-white pb-4 lg:sticky lg:-top-6 lg:-mt-6 lg:pt-6">
        <div className="grid grid-cols-3 gap-1 rounded-full bg-slate-900/[0.06] p-1" role="tablist" aria-label="Customize">
          {views.map((v) => (
            <button
              key={v.value}
              role="tab"
              aria-selected={view === v.value}
              onClick={() => {
                setLive(null);
                setView(v.value);
                // A new view starts at its top. On a phone the page itself scrolls, so it stays where it is.
                scrollBox(root.current)?.scrollTo({ top: 0 });
              }}
              className={`flex min-h-[36px] items-center justify-center gap-1.5 rounded-full text-sm font-semibold transition ${view === v.value ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-900"}`}
            >
              {v.label}
              {v.note && <span className="font-mono text-xs font-medium text-slate-500">{v.note}</span>}
              {v.value === "style" && t.outdated && <span className="h-1.5 w-1.5 rounded-full bg-brand-600" title="Your rules changed" />}
            </button>
          ))}
        </div>
      </div>
      <AiLine t={t} />

      {view === "content" && (
        <div className="divide-y divide-slate-100">
          <Summary plan={plan} state={state} change={change} part={part("summary")} />
          <Skills plan={plan} state={state} change={change} turn={turn} part={part("skills")} />
          {plan.sections.map((s, i) => (
            <SectionPart
              key={s.id}
              s={s}
              state={state}
              change={change}
              turn={turn}
              rewrite={t.rewriteLine}
              focus={live}
              part={part(s.id)}
              onMove={(by) => {
                const ids = plan.sections.map((x) => x.id);
                const to = i + by;
                if (to < 0 || to >= ids.length) return;
                [ids[i], ids[to]] = [ids[to], ids[i]];
                change({ order: ids });
              }}
              first={i === 0}
              last={i === plan.sections.length - 1}
            />
          ))}
        </div>
      )}
      {view === "match" && <Match t={t} plan={plan} />}
      {view === "style" && <Style t={t} plan={plan} state={state} prefs={prefs} onPrefs={onPrefs} />}
    </div>
  );
}

/** What the job asks for, and what was done about it. */
function Match({ t, plan }: { t: Tailor; plan: Plan }) {
  const { ai } = t;
  return (
    <div className="space-y-8">
      <Asks plan={plan} />
      {plan.notes.length > 0 && (
        <section>
          <p className="text-sm font-semibold text-slate-900">What we changed for this job</p>
          <ul className="mt-2 space-y-1.5 text-sm text-slate-500">
            {plan.notes.map((n) => (
              <li key={n} className="flex gap-2">
                <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-slate-400" aria-hidden />
                {n}
              </li>
            ))}
          </ul>
        </section>
      )}
      {ai.step === "done" && ai.dropped ? (
        <p className="text-xs text-slate-500">
          The check threw away {ai.dropped} AI version{ai.dropped === 1 ? "" : "s"} that said more than your CV does or broke a writing rule.
        </p>
      ) : null}
    </div>
  );
}

const TONES: { value: Tone; label: string; hint: string }[] = [
  { value: "plain", label: "Plain", hint: "Short lines in everyday words" },
  { value: "confident", label: "Confident", hint: "Strong verbs, result first" },
  { value: "detailed", label: "Detailed", hint: "Longer, keeps method and tools" },
];
const WORDS: { value: Wording; label: string; hint: string }[] = [
  { value: "own", label: "Mine", hint: "Exactly as in your profile" },
  { value: "lib", label: "Tidied", hint: "Your words, cleaned up" },
  { value: "ai", label: "AI", hint: "Reworded for this job, then checked" },
];

/** One setting: what it is on the left, the choice on the right. */
function Setting({ id, label, hint, children }: { id?: string; label: string; hint: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-4">
      <div className="min-w-0">
        {id ? (
          <label htmlFor={id} className="text-sm font-semibold text-slate-900">
            {label}
          </label>
        ) : (
          <div className="text-sm font-semibold text-slate-900">{label}</div>
        )}
        <div className="text-xs text-slate-500">{hint}</div>
      </div>
      {children}
    </div>
  );
}

/** How the whole CV is built, and how the AI writes for this job and every next one. */
function Style({ t, plan, state, prefs, onPrefs }: { t: Tailor; plan: Plan; state: TailorState; prefs: AiPrefs; onPrefs: (p: AiPrefs) => void }) {
  const { change } = t;
  const [err, setErr] = useState<string | null>(null);
  const save = (p: AiPrefs) => {
    setErr(null);
    saveAiPrefs(p).catch((e) => setErr((e as Error).message));
  };
  return (
    <div>
      <div className="divide-y divide-slate-100">
        <Setting id="focus" label="Kind of job" hint="Sets the order and the skill groups">
          <Select id="focus" className="w-full sm:w-64" value={state.family ?? ""} options={[{ value: "", label: `Automatic (${plan.family.name})` }, ...FAMILIES.map((f) => ({ value: f.id, label: f.name }))]} onChange={(v) => change({ family: v || null, order: null })} />
        </Setting>
        <Setting label="Length" hint={state.pages === 1 ? "Weaker lines are left off to fit" : "Room for more of your work"}>
          <Segmented
            value={String(state.pages)}
            options={[
              { value: "1", label: "One page" },
              { value: "2", label: "Two pages" },
            ]}
            onChange={(v) => change({ pages: v === "2" ? 2 : 1 })}
          />
        </Setting>
        <Setting label="Wording" hint={WORDS.find((w) => w.value === state.wording)!.hint}>
          <Segmented<Wording> value={state.wording} options={WORDS} onChange={(wording) => change({ wording, pick: Object.fromEntries(Object.entries(state.pick).filter(([, v]) => v === "custom")) })} />
        </Setting>
      </div>

      {state.wording === "ai" && (
        <section className="mt-4 rounded-2xl border border-slate-200 p-5" aria-label="How the AI writes">
          <p className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Sparkles className="h-4 w-4 text-brand-600" aria-hidden /> How the AI writes
          </p>
          <p className="mt-0.5 text-xs text-slate-500">Saved for every job and your cover letters. Never adds facts.</p>
          <div className="mt-4 grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="AI style">
            {TONES.map((x) => {
              const on = prefs.tone === x.value;
              return (
                <button
                  key={x.value}
                  role="radio"
                  aria-checked={on}
                  onClick={() => {
                    const p = { ...prefs, tone: x.value };
                    onPrefs(p);
                    save(p);
                  }}
                  className={`flex flex-col rounded-xl border px-3 py-2.5 text-left transition ${on ? "border-brand-600 ring-1 ring-brand-600" : "border-slate-200 hover:border-slate-400"}`}
                >
                  <span className={`block text-sm font-semibold ${on ? "text-brand-600" : "text-slate-900"}`}>{x.label}</span>
                  <span className="mt-0.5 block text-xs text-slate-500">{x.hint}</span>
                </button>
              );
            })}
          </div>
          <label htmlFor="ai-avoid" className="label mt-5">
            Words to never use
          </label>
          <input id="ai-avoid" className="input" maxLength={300} value={prefs.avoid} onChange={(e) => onPrefs({ ...prefs, avoid: e.target.value })} onBlur={() => save(prefs)} placeholder="keen, stakeholders, solutions" />
          <label htmlFor="ai-rules" className="label mt-4">
            Your own rules
          </label>
          <textarea id="ai-rules" className="textarea min-h-[72px] text-sm" maxLength={600} value={prefs.rules} onChange={(e) => onPrefs({ ...prefs, rules: e.target.value })} onBlur={() => save(prefs)} placeholder="Use British spelling. Put my finance work first." />
          {err && (
            <p className="mt-3 text-xs text-red-700" role="alert">
              {err}
            </p>
          )}
          {t.outdated && t.ai.step !== "busy" && (
            <button className="btn-primary mt-4 w-full" onClick={t.redo}>
              <Sparkles className="h-3.5 w-3.5" /> Rewrite my CV this way
            </button>
          )}
        </section>
      )}

      <button className="btn-ghost -ml-3 mt-4 text-sm" onClick={t.reset}>
        <RotateCcw className="h-3.5 w-3.5" /> Reset my choices
      </button>
    </div>
  );
}

function AiLine({ t }: { t: Tailor }) {
  const { ai, plan, state } = t;
  if (!plan || !state || state.wording !== "ai") return null;
  if (ai.step === "busy")
    return (
      <p className="mb-3 flex items-center gap-2 text-sm text-slate-500" role="status">
        <Spinner className="h-4 w-4 text-brand-600" /> Your CV is ready. AI is improving the wording.
      </p>
    );
  if (ai.step === "failed")
    return (
      <div className="note note-warn mb-4">
        <p>Your CV is ready with the tidied wording. The AI step didn&apos;t work: {ai.error}</p>
        <button className="btn-secondary mt-3" onClick={t.polish}>
          <Sparkles className="h-3.5 w-3.5" /> Try AI wording again
        </button>
      </div>
    );
  // Lines switched on after the AI ran still have the built-in wording.
  const tried = new Set(state.ai?.tried);
  const without = plan.sections.filter((s) => s.on).flatMap((s) => s.entries.filter((e) => e.on).flatMap((e) => e.bullets)).filter((b) => b.on && b.pick === "ai" && !b.ai && !tried.has(b.id)).length;
  if (ai.step === "idle" || (state.ai && !without)) return null;
  return (
    <button className="btn-secondary mb-3" onClick={t.polish}>
      <Sparkles className="h-3.5 w-3.5" /> Improve {without} more line{without === 1 ? "" : "s"} with AI
    </button>
  );
}

const ASK_ICON: Record<PlanAsk["state"], { icon: typeof Check; tone: string; label: string }> = {
  shown: { icon: Check, tone: "bg-emerald-50 text-emerald-700", label: "On your CV" },
  close: { icon: CircleDashed, tone: "bg-amber-50 text-amber-700", label: "Partly" },
  none: { icon: Minus, tone: "bg-slate-100 text-slate-500", label: "Not on your CV" },
};

/** What the job asks for, next to the line of the CV that answers it. */
function Asks({ plan }: { plan: Plan }) {
  const [all, setAll] = useState(false);
  if (!plan.asks.length)
    return plan.wanted ? (
      <p className="text-sm text-slate-900">
        Your CV shows <b className="font-semibold">{plan.shown}</b> of the <b className="font-semibold">{plan.wanted}</b> skills this job names.
      </p>
    ) : null;
  const rank = { shown: 0, close: 1, none: 2 };
  const list = [...plan.asks].sort((a, b) => rank[a.state] - rank[b.state] || Number(b.must) - Number(a.must) || b.weight - a.weight);
  const count = (s: PlanAsk["state"]) => list.filter((a) => a.state === s).length;
  const shown = count("shown");
  const visible = all ? list : list.slice(0, 5);
  return (
    <section>
      <p className="font-display text-xl font-bold tracking-[-0.02em] text-slate-900">
        {shown} of {list.length}
      </p>
      <p className="text-sm text-slate-500">things this job asks for are clearly on your CV{count("close") ? `, ${count("close")} partly` : ""}.</p>
      <div className="mt-3 flex h-2 gap-0.5 overflow-hidden rounded-full" aria-hidden>
        {list.map((a, i) => (
          <span key={i} className={`flex-1 ${a.state === "shown" ? "bg-emerald-600" : a.state === "close" ? "bg-amber-400" : "bg-slate-200"}`} />
        ))}
      </div>
      <ul className="mt-4 space-y-3">
        {visible.map((a) => {
          const { icon: Icon, tone, label } = ASK_ICON[a.state];
          return (
            <li key={a.text} className="flex gap-3 text-sm">
              <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${tone}`} title={label}>
                <Icon className="h-3 w-3" aria-hidden />
                <span className="sr-only">{label}:</span>
              </span>
              <div className="min-w-0">
                <div className="text-slate-900">
                  {a.text}
                  {a.must && a.state !== "shown" && <span className="ml-2 text-xs font-semibold text-slate-500">must-have</span>}
                </div>
                {a.by && <div className="mt-0.5 line-clamp-1 text-xs text-slate-500">You: {a.by}</div>}
              </div>
            </li>
          );
        })}
      </ul>
      {list.length > 5 && (
        <button className="tap mt-3 text-sm font-semibold text-brand-600 hover:text-brand-800" onClick={() => setAll(!all)}>
          {all ? "Show less" : `Show all ${list.length}`}
        </button>
      )}
    </section>
  );
}

interface PartState {
  open: boolean;
  /** Changes when this part was clicked on the page. */
  force: number;
  onToggle: () => void;
}

/** One part of the CV. The row says what is inside, so it rarely has to be opened just to look. */
function Part({ title, meta, off, part, actions, children }: { title: string; meta?: string; off?: boolean; part: PartState; actions?: React.ReactNode; children: React.ReactNode }) {
  const box = useRef<HTMLElement>(null);
  const { open, force } = part;
  const first = useRef(true);
  useLayoutEffect(() => {
    if (open && !first.current && !force) keepInView(box.current);
    first.current = false;
  }, [open, force]);
  useEffect(() => {
    if (force) bring(box.current);
  }, [force]);
  return (
    <section ref={box} className="group/part scroll-mt-20">
      <div className="flex items-center gap-2">
        <button className="flex min-h-[52px] min-w-0 flex-1 items-center gap-3 text-left" aria-expanded={open} onClick={part.onToggle}>
          <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${open ? "text-brand-600" : "-rotate-90 text-slate-400 group-hover/part:text-slate-900"}`} aria-hidden />
          <span className={`truncate text-[15px] font-semibold ${off ? "text-slate-500 line-through" : "text-slate-900"}`}>{title}</span>
          {meta && <span className="shrink-0 text-xs text-slate-500">{meta}</span>}
        </button>
        {actions}
      </div>
      {open && <div className="animate-fade-in pb-6 sm:pl-7">{children}</div>}
    </section>
  );
}

function Summary({ plan, state, change, part }: { plan: Plan; state: TailorState; change: Change; part: PartState }) {
  const [draft, setDraft] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const now = plan.summary;
  const options = [...(state.summary === "custom" && now ? [now] : []), ...plan.summaries];
  return (
    <Part title="Summary" meta={now?.label} part={part}>
      <div className="space-y-2" role="radiogroup" aria-label="Summary">
        {options.filter((s) => all || s.id === now?.id).map((s) => {
          const on = now?.id === s.id;
          return (
            <button
              key={s.id}
              role="radio"
              aria-checked={on}
              onClick={() => change({ summary: s.id })}
              className={`block w-full rounded-xl border px-4 py-3 text-left transition ${on ? (all ? "border-brand-600 ring-1 ring-brand-600" : "border-slate-200") : "border-slate-200 hover:border-slate-400"}`}
            >
              {all && <span className={`mb-1 block text-xs font-semibold ${on ? "text-brand-600" : "text-slate-500"}`}>{s.label}</span>}
              <span className="block text-sm leading-relaxed text-slate-900">{s.text}</span>
            </button>
          );
        })}
      </div>
      {draft === null ? (
        <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm font-semibold text-brand-600">
          {options.length > 1 && (
            <button className="tap hover:text-brand-800" aria-expanded={all} onClick={() => setAll(!all)}>
              {all ? "Show only this one" : `See ${options.length - 1} other version${options.length === 2 ? "" : "s"}`}
            </button>
          )}
          <button className="tap inline-flex items-center gap-2 hover:text-brand-800" onClick={() => setDraft(now?.text ?? "")}>
            <Pencil className="h-3.5 w-3.5" /> Edit
          </button>
        </div>
      ) : (
        <div className="mt-3">
          <textarea className="textarea min-h-[120px] text-sm" value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="Your summary" autoFocus />
          <div className="mt-2 flex gap-2">
            <button
              className="btn-primary"
              onClick={() => {
                change({ summary: "custom", summaryText: draft.trim() });
                setDraft(null);
              }}
            >
              Use this
            </button>
            <button className="btn-ghost" onClick={() => setDraft(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </Part>
  );
}

function Skills({ plan, state, change, turn, part }: { plan: Plan; state: TailorState; change: Change; turn: (id: string, on: boolean) => void; part: PartState }) {
  const [text, setText] = useState("");
  const all = plan.skills.flatMap((r) => r.items);
  const add = (name: string) => {
    const s = name.trim().replace(/[|,;]+/g, " ").slice(0, 60);
    if (s && !state.added.some((a) => a.toLowerCase() === s.toLowerCase())) change({ added: [...state.added, s] });
  };
  const mine = new Set(state.added.map((a) => `k:${a.toLowerCase()}`));
  const missing = plan.missing.filter((m) => !state.added.includes(m.name));
  return (
    <Part title="Skills" meta={`${all.filter((k) => k.on).length} of ${all.length}`} part={part}>
      <p className="mb-4 flex flex-wrap items-center gap-x-1.5 text-xs text-slate-500">
        Tap to switch on or off. <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" aria-hidden /> The job asks for it.
      </p>
      <div className="space-y-3">
        {plan.skills.map((r) => (
          <div key={r.label} className="grid gap-1.5 sm:grid-cols-[6.5rem_1fr] sm:gap-3">
            <div className="text-xs font-semibold text-slate-500 sm:pt-2">{r.label}</div>
            <div className="flex flex-wrap gap-1.5">
              {r.items.map((k) => (
                <button
                  key={k.id}
                  aria-pressed={k.on}
                  onClick={() => (mine.has(k.id) ? change({ added: state.added.filter((a) => `k:${a.toLowerCase()}` !== k.id) }) : turn(k.id, !k.on))}
                  className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-full border px-3 text-sm transition ${
                    k.on ? "border-slate-300 bg-white text-slate-900 hover:border-slate-900" : "border-dashed border-slate-300 text-slate-500 hover:border-slate-500"
                  }`}
                >
                  {k.wanted && <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" aria-hidden />}
                  {k.text}
                  {k.wanted && <span className="sr-only"> (the job asks for it)</span>}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
      {missing.length > 0 && (
        <div className="mt-6 rounded-2xl bg-slate-50 p-4">
          <p className="text-sm font-semibold text-slate-900">The job also asks for these</p>
          <p className="mt-0.5 text-xs text-slate-500">Add one only if it is true for you.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {missing.map((m) => (
              <button
                key={m.name}
                onClick={() => add(m.name)}
                title={m.worded ? `Your CV says "${m.worded}"` : m.near ? `You have ${m.near}` : undefined}
                className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 text-sm text-slate-900 transition hover:border-slate-900"
              >
                <Plus className="h-3 w-3 text-slate-500" aria-hidden /> {m.name}
                {m.worded && <span className="text-xs text-slate-500">you wrote &ldquo;{m.worded}&rdquo;</span>}
              </button>
            ))}
          </div>
        </div>
      )}
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          add(text);
          setText("");
        }}
      >
        <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Add another skill you have" aria-label="Add another skill you have" />
        <button className="btn-secondary" disabled={!text.trim()}>
          Add
        </button>
      </form>
    </Part>
  );
}

/** On the CV or not, for a whole part. */
function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button role="switch" aria-checked={on} aria-label={label} title={on ? "On your CV" : "Left off"} onClick={() => onChange(!on)} className="tap relative flex h-9 w-9 shrink-0 items-center justify-center">
      <span className={`flex h-5 w-9 items-center rounded-full p-0.5 transition-colors ${on ? "bg-brand-600" : "bg-slate-300"}`}>
        <span className={`h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${on ? "translate-x-4" : ""}`} />
      </span>
    </button>
  );
}

const nice = (h: string) => h.charAt(0) + h.slice(1).toLowerCase();

function SectionPart({
  s,
  state,
  change,
  turn,
  rewrite,
  focus,
  part,
  onMove,
  first,
  last,
}: {
  s: PlanSection;
  state: TailorState;
  change: Change;
  turn: (id: string, on: boolean) => void;
  rewrite: Rewrite;
  focus: { id: string; n: number } | null;
  part: PartState;
  onMove: (by: number) => void;
  first: boolean;
  last: boolean;
}) {
  const items = s.entries.length || s.lines.length;
  const on = s.entries.filter((e) => e.on).length + s.lines.filter((l) => l.on).length;
  const icon = "flex h-9 w-9 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30";
  // The arrows only show for the part in hand, so the list stays quiet.
  const arrows = part.open ? "flex" : "hidden lg:flex lg:opacity-0 lg:group-hover/part:opacity-100 lg:group-focus-within/part:opacity-100";
  return (
    <Part
      title={nice(s.heading)}
      meta={s.on ? (on === items ? String(items) : `${on} of ${items}`) : "Left off"}
      off={!s.on}
      part={part}
      actions={
        <>
          <span className={`${arrows} transition-opacity`}>
          <button className={icon} disabled={first} onClick={() => onMove(-1)} aria-label={`Move ${nice(s.heading)} up`}>
            <ArrowUp className="h-4 w-4" />
          </button>
          <button className={icon} disabled={last} onClick={() => onMove(1)} aria-label={`Move ${nice(s.heading)} down`}>
            <ArrowDown className="h-4 w-4" />
          </button>
          </span>
          <Switch on={s.on} onChange={(v) => turn(s.id, v)} label={`Show ${nice(s.heading)}`} />
        </>
      }
    >
      <div className={s.on ? "" : "opacity-50"}>
        {s.lines.map((l) => (
          <div key={l.id} className="flex items-start gap-3 py-1.5">
            <Tick on={l.on} onChange={(v) => turn(l.id, v)} label={l.text} />
            <span className={`pt-0.5 text-sm ${l.on ? "text-slate-900" : "text-slate-500"}`}>{l.text}</span>
          </div>
        ))}
        <div className="space-y-5">
          {s.entries.map((e) => (
            <Entry key={e.id} e={e} state={state} change={change} turn={turn} rewrite={rewrite} focus={focus} />
          ))}
        </div>
      </div>
    </Part>
  );
}

function Entry({ e, state, change, turn, rewrite, focus }: { rewrite: Rewrite; e: PlanEntry; state: TailorState; change: Change; turn: (id: string, on: boolean) => void; focus: { id: string; n: number } | null }) {
  // Lines left off are folded away. Switching one off here keeps them in sight, so nothing seems to vanish.
  const [showOff, setShowOff] = useState(false);
  const off = e.bullets.filter((b) => !b.on).length;
  const shown = showOff || off === e.bullets.length ? e.bullets : e.bullets.filter((b) => b.on);
  const flip = (id: string, on: boolean) => {
    if (!on) setShowOff(true);
    turn(id, on);
  };
  const [title, ...rest] = e.header.split("|").map((x) => x.trim());
  return (
    <div>
      {e.header && (
        <div className="flex items-start gap-3">
          <Tick on={e.on} onChange={(v) => turn(e.id, v)} label={`Show ${title}`} />
          <div className="min-w-0 pt-0.5">
            <div className={`text-sm font-semibold ${e.on ? "text-slate-900" : "text-slate-500"}`}>{title}</div>
            {rest.length > 0 && <div className="text-xs text-slate-500">{rest.join(", ")}</div>}
          </div>
        </div>
      )}
      {e.on && (
        <ul className="mt-1 sm:pl-8">
          {shown.map((b) => (
            <Bullet key={b.id} b={b} state={state} change={change} turn={flip} rewrite={(how, note) => rewrite(b, e.header, how, note)} focus={focus?.id === b.id ? focus.n : 0} />
          ))}
          {off > 0 && off < e.bullets.length && (
            <li>
              <button className="tap py-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900" aria-expanded={showOff} onClick={() => setShowOff(!showOff)}>
                {showOff ? "Hide the lines left off" : `${off} line${off === 1 ? "" : "s"} left off`}
              </button>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

const WORDING: Record<Wording, string> = { own: "Mine", lib: "Tidied", ai: "AI" };

function Bullet({ b, state, change, turn, rewrite, focus }: { rewrite: (how: LineHow, note: string) => ReturnType<Rewrite>; b: PlanBullet; state: TailorState; change: Change; turn: (id: string, on: boolean) => void; focus: number }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(b.text);
  const row = useRef<HTMLLIElement>(null);
  useEffect(() => setDraft(b.text), [b.text]);
  // Clicked on the page: open this line and bring it into view.
  useEffect(() => {
    if (!focus) return;
    setOpen(true);
    bring(row.current);
  }, [focus]);

  // The same words twice isn't a choice.
  const versions = (["own", "lib", "ai"] as Wording[]).filter((v, i, a) => {
    const text = b[v];
    return text && a.findIndex((x) => b[x] === text) === i;
  });
  const now = (["own", "lib", "ai"] as Wording[]).find((v) => b[v] === b.text);
  const use = (text: string) => change({ pick: { ...state.pick, [b.id]: "custom" }, custom: { ...state.custom, [b.id]: text } });
  const saveDraft = () => {
    const text = draft.trim().replace(/\s+/g, " ");
    if (!text || text === b.text) return setDraft(b.text);
    use(text);
  };
  return (
    <li ref={row} className={`group/line scroll-mt-24 transition ${open ? "my-2 rounded-2xl border border-slate-200 p-3 sm:-mx-3" : "py-2"}`}>
      <div className="flex items-start gap-3">
        <Tick on={b.on} onChange={(v) => turn(b.id, v)} label={b.text} />
        <button className="min-w-0 flex-1 pt-0.5 text-left" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? (
            <span className="flex items-center justify-between text-xs font-semibold text-slate-500">
              {b.on ? "On your CV" : "Left off"} <span className="text-brand-600">Done</span>
            </span>
          ) : (
            <span className={`block text-sm ${b.on ? "text-slate-900" : "text-slate-500"}`}>{b.text}</span>
          )}
          {b.answers && b.on && !open && <span className="mt-0.5 line-clamp-1 block text-xs text-emerald-700">For: {b.answers}</span>}
        </button>
{!open && <Pencil className="mt-1.5 h-3.5 w-3.5 shrink-0 text-slate-400 transition-opacity lg:opacity-0 lg:group-hover/line:opacity-100" aria-hidden />}
      </div>
      {open && (
        <div className="mt-2 animate-fade-in space-y-3">
          <textarea
            className="textarea min-h-[76px] text-sm"
            value={draft}
            onChange={(ev) => setDraft(ev.target.value)}
            onBlur={saveDraft}
            onKeyDown={(ev) => {
              if (ev.key === "Enter") {
                ev.preventDefault();
                saveDraft();
                setOpen(false);
              }
            }}
            aria-label="Edit this line"
          />
          {versions.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="w-16 text-xs font-semibold text-slate-500">Version</span>
              {versions.map((v) => (
                <button
                  key={v}
                  aria-pressed={now === v}
                  onClick={() => change({ pick: { ...state.pick, [b.id]: v } })}
                  className={`min-h-[32px] rounded-full border px-3 text-xs font-semibold transition ${now === v ? "border-brand-600 text-brand-600 ring-1 ring-brand-600" : "border-slate-200 text-slate-500 hover:border-slate-900 hover:text-slate-900"}`}
                >
                  {WORDING[v]}
                </button>
              ))}
            </div>
          )}
          <LineAi b={b} others={state.ai?.alts?.[b.id] ?? []} rewrite={rewrite} use={use} />
          {b.answers && <p className="text-xs text-emerald-700">Answers: {b.answers}</p>}
        </div>
      )}
    </li>
  );
}

const HOWS: { how: LineHow; label: string }[] = [
  { how: "shorter", label: "Shorter" },
  { how: "stronger", label: "Stronger" },
  { how: "job", label: "Closer to the job" },
];

/** New AI versions of one line. Nothing changes on the CV until one is picked. */
function LineAi({ b, others, rewrite, use }: { b: PlanBullet; others: string[]; rewrite: (how: LineHow, note: string) => ReturnType<Rewrite>; use: (text: string) => void }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<LineHow | null>(null);
  const [found, setFound] = useState<string[] | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const run = async (how: LineHow) => {
    if (busy) return;
    setBusy(how);
    setMsg(null);
    try {
      const r = await rewrite(how, how === "note" ? note.trim() : "");
      setFound(r.options);
      if (!r.options.length) setMsg(r.why ? `The AI's versions didn't pass the check (${r.why}), so none are shown. Add a true detail below and try again.` : "The AI had nothing better for this line.");
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const list = (found?.length ? found : others).filter((x) => x !== b.text);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="flex w-16 items-center gap-1 text-xs font-semibold text-slate-500">
          <Sparkles className="h-3.5 w-3.5 text-brand-600" aria-hidden /> Make it
        </span>
        {HOWS.map((h) => (
          <button
            key={h.how}
            disabled={busy !== null}
            onClick={() => run(h.how)}
            className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-slate-200 px-3 text-xs font-semibold text-slate-900 transition hover:border-slate-900 disabled:opacity-60"
          >
            {busy === h.how && <Spinner className="h-3 w-3" />}
            {h.label}
          </button>
        ))}
      </div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (note.trim()) run("note");
        }}
      >
        <input className="input text-sm" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder={b.ask ?? "Add a true detail, or say what to change"} aria-label="Tell the AI what to change in this line" />
        <button className="btn-secondary" disabled={!note.trim() || busy !== null}>
          {busy === "note" && <Spinner className="h-3.5 w-3.5" />} Rewrite
        </button>
      </form>
      {msg && (
        <p className="text-xs text-slate-500" role="status">
          {msg}
        </p>
      )}
      {list.length > 0 && (
        <div className="space-y-1.5" role="group" aria-label="Other versions">
          <p className="text-xs font-semibold text-slate-500">Tap one to use it</p>
          {list.map((x) => (
            <button key={x} onClick={() => use(x)} className="block w-full rounded-lg border border-slate-200 px-3 py-2 text-left text-sm text-slate-900 transition hover:border-brand-600 hover:bg-brand-50">
              {x}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Tick({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button role="checkbox" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className="tap relative flex h-6 w-5 shrink-0 items-center justify-center">
      <span className={`flex h-5 w-5 items-center justify-center rounded-md border transition ${on ? "border-brand-600 bg-brand-600 text-white" : "border-slate-300 bg-white hover:border-slate-500"}`}>
        {on && <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden />}
      </span>
    </button>
  );
}

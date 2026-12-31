"use client";

import { useEffect, useRef, useState } from "react";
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

/** Scrolls inside the panel when it has its own scrollbar, so the page next to it stays put. */
function bring(el: HTMLElement | null) {
  let box = el?.parentElement;
  while (box && !(box.scrollHeight > box.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
  if (!el || !box || box === document.documentElement || box === document.body) return el?.scrollIntoView({ block: "center", behavior: "smooth" });
  box.scrollTo({ top: box.scrollTop + el.getBoundingClientRect().top - box.getBoundingClientRect().top - box.clientHeight / 4, behavior: "smooth" });
}

/** Every part of the tailored CV, open to change. The page next to it follows at once. */
export function Customize({ t, focus, onSee, prefs, onPrefs }: { t: Tailor; focus: { id: string; n: number } | null; onSee: () => void; prefs: AiPrefs; onPrefs: (p: AiPrefs) => void }) {
  const { plan, state, ai, change } = t;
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

  return (
    <div className="space-y-6">
      <AiLine t={t} />
      <Asks plan={plan} />

      <div className="grid gap-4 border-t border-slate-100 pt-6 sm:grid-cols-[auto_1fr] sm:items-center sm:gap-x-6">
        <label htmlFor="focus" className="text-sm font-semibold text-slate-900">
          Focus
        </label>
        <Select id="focus" className="max-w-xs" value={state.family ?? ""} options={[{ value: "", label: `Automatic (${plan.family.name})` }, ...FAMILIES.map((f) => ({ value: f.id, label: f.name }))]} onChange={(v) => change({ family: v || null, order: null })} />
        <span className="text-sm font-semibold text-slate-900">Length</span>
        <div>
          <Segmented
            value={String(state.pages)}
            options={[
              { value: "1", label: "One page" },
              { value: "2", label: "Two pages" },
            ]}
            onChange={(v) => change({ pages: v === "2" ? 2 : 1 })}
          />
        </div>
        <span className="text-sm font-semibold text-slate-900">Wording</span>
        <div>
          <Segmented<Wording>
            value={state.wording}
            options={[
              { value: "own", label: "Mine" },
              { value: "lib", label: "Tidied" },
              { value: "ai", label: "AI" },
            ]}
            onChange={(wording) => change({ wording, pick: Object.fromEntries(Object.entries(state.pick).filter(([, v]) => v === "custom")) })}
          />
        </div>
      </div>
      {state.wording === "ai" && <AiRules t={t} prefs={prefs} onPrefs={onPrefs} />}

      <div className="divide-y divide-slate-100 border-y border-slate-100">
        <Summary plan={plan} state={state} change={change} force={focus?.id === "summary" ? focus.n : 0} />
        <Skills plan={plan} state={state} change={change} turn={turn} force={focus?.id === "skills" ? focus.n : 0} />
        {plan.sections.map((s, i) => (
          <SectionPart
            key={s.id}
            s={s}
            state={state}
            change={change}
            turn={turn}
            rewrite={t.rewriteLine}
            focus={focus}
            open={i < 2}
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

      {plan.notes.length > 0 && (
        <div>
          <p className="text-sm font-semibold text-slate-900">What changed</p>
          <ul className="mt-2 space-y-1 text-sm text-slate-500">
            {plan.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <button className="btn-ghost -ml-3 text-sm" onClick={t.reset}>
          <RotateCcw className="h-3.5 w-3.5" /> Reset my choices
        </button>
      </div>
      {ai.step === "done" && ai.dropped ? (
        <p className="text-xs text-slate-500">
          The fact check threw away {ai.dropped} AI line{ai.dropped === 1 ? "" : "s"} that said more than your CV does. The tidied wording is used there.
        </p>
      ) : null}
    </div>
  );
}

const TONES: { value: Tone; label: string; hint: string }[] = [
  { value: "plain", label: "Plain", hint: "Short lines in everyday words." },
  { value: "confident", label: "Confident", hint: "Strong verbs, result first. Never more than is true." },
  { value: "detailed", label: "Detailed", hint: "Longer lines that keep the method and tools." },
];

/** How the AI writes, for this job and every next one. */
function AiRules({ t, prefs, onPrefs }: { t: Tailor; prefs: AiPrefs; onPrefs: (p: AiPrefs) => void }) {
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const own = [prefs.avoid, prefs.rules].filter((x) => x.trim()).length;
  const save = (p: AiPrefs) => {
    setErr(null);
    saveAiPrefs(p).catch((e) => setErr((e as Error).message));
  };
  return (
    <section className="rounded-2xl bg-slate-50 p-4" aria-label="How the AI writes">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <span className="text-sm font-semibold text-slate-900">AI style</span>
        <Segmented<Tone>
          value={prefs.tone}
          options={TONES}
          onChange={(tone) => {
            const p = { ...prefs, tone };
            onPrefs(p);
            save(p);
          }}
        />
        <button className="tap inline-flex items-center gap-1.5 text-sm font-semibold text-brand-600 hover:text-brand-800" aria-expanded={open} onClick={() => setOpen(!open)}>
          <ChevronDown className={`h-4 w-4 transition-transform ${open ? "" : "-rotate-90"}`} aria-hidden /> My rules{own ? " (on)" : ""}
        </button>
      </div>
      <p className="mt-2 text-xs text-slate-500">{TONES.find((x) => x.value === prefs.tone)!.hint} Saved for every job.</p>
      {open && (
        <div className="mt-4 space-y-4">
          <div>
            <label htmlFor="ai-avoid" className="label">
              Words to never use
            </label>
            <input id="ai-avoid" className="input" maxLength={300} value={prefs.avoid} onChange={(e) => onPrefs({ ...prefs, avoid: e.target.value })} onBlur={() => save(prefs)} placeholder="keen, stakeholders, solutions" />
          </div>
          <div>
            <label htmlFor="ai-rules" className="label">
              Anything else the AI should follow
            </label>
            <textarea id="ai-rules" className="textarea min-h-[84px] text-sm" maxLength={600} value={prefs.rules} onChange={(e) => onPrefs({ ...prefs, rules: e.target.value })} onBlur={() => save(prefs)} placeholder="Use British spelling. Put my finance work first. Call it a capstone, not a class project." />
          </div>
          <p className="text-xs text-slate-500">These also count for your cover letters. They never add facts to your CV.</p>
        </div>
      )}
      {err && (
        <p className="mt-3 text-xs text-red-700" role="alert">
          {err}
        </p>
      )}
      {t.outdated && t.ai.step !== "busy" && (
        <button className="btn-primary mt-4" onClick={t.redo}>
          <Sparkles className="h-3.5 w-3.5" /> Rewrite my CV this way
        </button>
      )}
    </section>
  );
}

function AiLine({ t }: { t: Tailor }) {
  const { ai, plan, state } = t;
  if (!plan || !state || state.wording !== "ai") return null;
  if (ai.step === "busy")
    return (
      <p className="flex items-center gap-2 text-sm text-slate-500" role="status">
        <Spinner className="h-4 w-4 text-brand-600" /> Your CV is ready. AI is improving the wording.
      </p>
    );
  if (ai.step === "failed")
    return (
      <div className="note note-warn">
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
    <button className="btn-secondary" onClick={t.polish}>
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

/** One part of the CV that opens and closes. */
function Part({ title, meta, open: startOpen, force, actions, children }: { title: string; meta?: string; open?: boolean; force?: number; actions?: React.ReactNode; children: React.ReactNode }) {
  const [open, setOpen] = useState(Boolean(startOpen));
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!force) return;
    setOpen(true);
    bring(box.current);
  }, [force]);
  return (
    <section ref={box} className="scroll-mt-20">
      <div className="flex items-center gap-1">
        <button className="flex min-w-0 flex-1 items-center gap-2 py-4 text-left" aria-expanded={open} onClick={() => setOpen(!open)}>
          <ChevronDown className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${open ? "" : "-rotate-90"}`} aria-hidden />
          <span className="truncate text-sm font-semibold text-slate-900">{title}</span>
          {meta && <span className="shrink-0 text-xs text-slate-500">{meta}</span>}
        </button>
        {actions}
      </div>
      {open && <div className="pb-5">{children}</div>}
    </section>
  );
}

function Summary({ plan, state, change, force }: { plan: Plan; state: TailorState; change: Change; force: number }) {
  const [draft, setDraft] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const now = plan.summary;
  const options = [...(state.summary === "custom" && now ? [now] : []), ...plan.summaries];
  return (
    <Part title="Summary" meta={now?.label} open force={force}>
      <div className="space-y-2" role="radiogroup" aria-label="Summary">
        {options.filter((s) => all || s.id === now?.id).map((s) => {
          const on = now?.id === s.id;
          return (
            <button
              key={s.id}
              role="radio"
              aria-checked={on}
              onClick={() => change({ summary: s.id })}
              className={`block w-full rounded-lg border px-4 py-3 text-left transition ${on ? "border-brand-600 bg-brand-50" : "border-slate-200 hover:border-slate-400"}`}
            >
              <span className={`text-xs font-semibold ${on ? "text-brand-600" : "text-slate-500"}`}>{s.label}</span>
              <span className={`mt-1 block text-sm ${on ? "text-slate-900" : "text-slate-500"}`}>{s.text}</span>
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

function Skills({ plan, state, change, turn, force }: { plan: Plan; state: TailorState; change: Change; turn: (id: string, on: boolean) => void; force: number }) {
  const [text, setText] = useState("");
  const all = plan.skills.flatMap((r) => r.items);
  const add = (name: string) => {
    const s = name.trim().replace(/[|,;]+/g, " ").slice(0, 60);
    if (s && !state.added.some((a) => a.toLowerCase() === s.toLowerCase())) change({ added: [...state.added, s] });
  };
  const mine = new Set(state.added.map((a) => `k:${a.toLowerCase()}`));
  const missing = plan.missing.filter((m) => !state.added.includes(m.name));
  return (
    <Part title="Skills" meta={`${all.filter((k) => k.on).length} of ${all.length} on`} open force={force}>
      <p className="mb-3 text-xs text-slate-500">
        Tap to switch a skill on or off. A <span className="font-semibold text-emerald-700">green</span> dot means the job asks for it.
      </p>
      <div className="space-y-3">
        {plan.skills.map((r) => (
          <div key={r.label}>
            <div className="mb-1.5 text-xs font-semibold text-slate-500">{r.label}</div>
            <div className="flex flex-wrap gap-2">
              {r.items.map((k) => (
                <button
                  key={k.id}
                  aria-pressed={k.on}
                  onClick={() => (mine.has(k.id) ? change({ added: state.added.filter((a) => `k:${a.toLowerCase()}` !== k.id) }) : turn(k.id, !k.on))}
                  className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-full border px-3 text-sm transition ${
                    k.on ? "border-brand-200 bg-brand-50 text-brand-800" : "border-dashed border-slate-300 text-slate-500 hover:border-slate-400"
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
        <div className="mt-5 rounded-lg bg-slate-50 p-4">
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

const nice = (h: string) => h.charAt(0) + h.slice(1).toLowerCase();

function SectionPart({
  s,
  state,
  change,
  turn,
  rewrite,
  focus,
  open,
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
  open: boolean;
  onMove: (by: number) => void;
  first: boolean;
  last: boolean;
}) {
  const items = s.entries.length || s.lines.length;
  const on = s.entries.filter((e) => e.on).length + s.lines.filter((l) => l.on).length;
  const here = focus && (focus.id === s.id || s.entries.some((e) => e.id === focus.id || e.bullets.some((b) => b.id === focus.id)));
  const icon = "flex h-9 w-9 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30";
  return (
    <Part
      title={nice(s.heading)}
      meta={s.on ? `${on} of ${items} on` : "Off"}
      open={open}
      force={here ? focus!.n : undefined}
      actions={
        <>
          <button className={icon} disabled={first} onClick={() => onMove(-1)} aria-label={`Move ${nice(s.heading)} up`}>
            <ArrowUp className="h-4 w-4" />
          </button>
          <button className={icon} disabled={last} onClick={() => onMove(1)} aria-label={`Move ${nice(s.heading)} down`}>
            <ArrowDown className="h-4 w-4" />
          </button>
          <Tick on={s.on} onChange={(v) => turn(s.id, v)} label={`Show ${nice(s.heading)}`} />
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
        <ul className="mt-1 divide-y divide-slate-100 pl-8">
          {e.bullets.map((b) => (
            <Bullet key={b.id} b={b} state={state} change={change} turn={turn} rewrite={(how, note) => rewrite(b, e.header, how, note)} focus={focus?.id === b.id ? focus.n : 0} />
          ))}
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
    <li ref={row} className="scroll-mt-24 py-2.5">
      <div className="flex items-start gap-3">
        <Tick on={b.on} onChange={(v) => turn(b.id, v)} label={b.text} />
        <button className="min-w-0 flex-1 pt-0.5 text-left" aria-expanded={open} onClick={() => setOpen(!open)}>
          <span className={`block text-sm ${b.on ? "text-slate-900" : "text-slate-500"}`}>{b.text}</span>
          {b.answers && b.on && !open && <span className="mt-0.5 line-clamp-1 block text-xs text-emerald-700">For: {b.answers}</span>}
        </button>
        <Pencil className="mt-1.5 h-3.5 w-3.5 shrink-0 text-slate-300" aria-hidden />
      </div>
      {open && (
        <div className="mt-2 animate-fade-in space-y-3 pl-8">
          {versions.length > 1 && (
            <div className="flex flex-wrap gap-2">
              {versions.map((v) => (
                <button
                  key={v}
                  aria-pressed={now === v}
                  onClick={() => change({ pick: { ...state.pick, [b.id]: v } })}
                  className={`min-h-[32px] rounded-full border px-3 text-xs font-semibold transition ${now === v ? "border-brand-600 bg-brand-600 text-white" : "border-slate-200 text-slate-500 hover:border-slate-900 hover:text-slate-900"}`}
                >
                  {WORDING[v]}
                </button>
              ))}
            </div>
          )}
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
      <div className="flex flex-wrap items-center gap-2">
        <Sparkles className="h-3.5 w-3.5 text-brand-600" aria-hidden />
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

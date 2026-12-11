"use client";

// The profile form: every section of the candidate's profile. Used on the
// Profile page. Each block is optional.

import { useMemo, useRef, useState } from "react";
import { Award, BookOpen, Sparkles, Briefcase, ChevronDown, FolderKanban, Globe, Heart, Layers, Plus, Search, Trash2, Users, X } from "lucide-react";
import {
  CRED_KINDS,
  ENTRY_KINDS,
  ENTRY_SECTION,
  SKILL_CATEGORIES,
  SKILL_LEVELS,
  newId,
  splitSkills,
  type BankEntry,
  type MasterProfile,
  type SkillCategory,
} from "@/lib/bank";

export type Section = "identity" | "summaries" | "work" | "projects" | "activities" | "other" | "skills" | "credentials" | "extras";
export const ALL_SECTIONS: Section[] = ["identity", "summaries", "work", "projects", "activities", "other", "skills", "credentials", "extras"];

const WORK: BankEntry["kind"][] = ["Work", "Freelance"];
const PROJECTS: BankEntry["kind"][] = ["Project", "Academic"];
const ACTIVITIES: BankEntry["kind"][] = ["Extracurricular", "Volunteer"];
const OTHER: BankEntry["kind"][] = ["Other"];

const CRED_HINT: Record<(typeof CRED_KINDS)[number], [string, string]> = {
  Degree: ["Degree, e.g. BSc Finance", "University"],
  School: ["e.g. IB, A-Levels", "School name"],
  Bootcamp: ["Bootcamp, e.g. Data Analytics Bootcamp", "Provider"],
  Course: ["Course name", "Provider, e.g. Coursera"],
  Certification: ["Certificate, e.g. Google Data Analytics", "Issuer"],
  Award: ["Award or scholarship", "Given by"],
  Other: ["Name", "Given by"],
};

export function ProfileSections({
  bank,
  set,
  open,
  toggle,
  writeSummary,
}: {
  bank: MasterProfile;
  set: (patch: Partial<MasterProfile>) => void;
  open: Set<Section>;
  toggle: (s: Section) => void;
  /** Drafts a summary from the profile; resolves to the text. */
  writeSummary?: () => Promise<string>;
}) {
  const [drafting, setDrafting] = useState(false);
  const [draftErr, setDraftErr] = useState("");
  async function draft() {
    if (!writeSummary) return;
    setDrafting(true);
    setDraftErr("");
    try {
      const text = await writeSummary();
      // New draft goes first (that's the one on the CV); older versions are kept below.
      if (text.trim()) set({ summaries: [{ label: "Written from my profile", text: text.trim() }, ...bank.summaries] });
    } catch (e) {
      setDraftErr((e as Error).message);
    } finally {
      setDrafting(false);
    }
  }
  const count = (kinds: BankEntry["kind"][]) => bank.entries.filter((e) => kinds.includes(e.kind) && (e.title.trim() || e.bullets.trim())).length;
  const entries = (s: Section, icon: React.ComponentType<{ className?: string }>, title: string, hint: string, kinds: BankEntry["kind"][], addLabel: string, placeholder: string) => (
    <Block icon={icon} title={title} hint={hint} count={count(kinds)} open={open.has(s)} onToggle={() => toggle(s)}>
      <EntriesEditor entries={bank.entries} onChange={(e) => set({ entries: e })} kinds={kinds} addLabel={addLabel} placeholder={placeholder} />
    </Block>
  );

  return (
    <div className="space-y-3">
      <Block
        icon={Globe}
        title="Contact and links"
        hint="Titles, nationality, phone, email and links"
        count={Object.values(bank.identity).filter((x) => x.trim()).length}
        open={open.has("identity")}
        onToggle={() => toggle("identity")}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          {(
            [
              ["headline", "Titles (up to 3, split with |)", "Data Analyst | Fintech | Business Analyst"],
              ["nationality", "Nationality", "Bahraini"],
              ["email", "Email", "you@email.com"],
              ["phone", "Phone", "+973 …"],
              ["location", "Location", "Manama, Bahrain"],
              ["linkedin", "LinkedIn", "linkedin.com/in/…"],
              ["github", "GitHub", "github.com/…"],
              ["portfolio", "Portfolio or website", "https://…"],
            ] as const
          ).map(([k, label, ph]) => (
            <div key={k} className={k === "headline" ? "sm:col-span-2" : ""}>
              <label className="label" htmlFor={`id-${k}`}>{label}</label>
              <input
                id={`id-${k}`}
                className="input"
                value={bank.identity[k]}
                placeholder={ph}
                onChange={(e) => set({ identity: { ...bank.identity, [k]: e.target.value } })}
              />
            </div>
          ))}
        </div>
      </Block>

      <Block
        icon={BookOpen}
        title="Summary"
        hint="The first one goes on your CV. Tailoring rewrites it for each job."
        count={bank.summaries.filter((s) => s.text.trim()).length}
        open={open.has("summaries")}
        onToggle={() => toggle("summaries")}
      >
        <div className="space-y-3">
          {writeSummary && (
            <div className="rounded-xl border border-brand-100 bg-brand-50/60 p-3 text-sm text-slate-700">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  <b>Present + Past + Future:</b> who you are, what you bring, and what you want to do. 3 sentences, 5 lines at most.
                </span>
                <button type="button" className="btn-primary py-1.5 text-sm" onClick={draft} disabled={drafting}>
                  {drafting ? <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent" /> : <Sparkles className="h-4 w-4" />}
                  Write it for me
                </button>
              </div>
              <p className="mt-1.5 text-xs text-slate-500">Uses only what is in your profile, so fill in the other sections first. Your current summary stays below.</p>
              {draftErr && <p className="mt-1.5 text-xs text-rose-600">{draftErr}</p>}
            </div>
          )}
          {bank.summaries.map((s, i) => (
            <div key={i} className="rounded-xl border border-slate-100 bg-slate-50/50 p-3">
              <div className="mb-2 flex items-center gap-2">
                <input
                  className="input py-1.5 text-sm font-semibold"
                  value={s.label}
                  placeholder="Label, e.g. Data focus"
                  onChange={(e) => set({ summaries: bank.summaries.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })}
                  aria-label="Summary label"
                />
                {i === 0 && <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">On your CV</span>}
                <RemoveButton onClick={() => set({ summaries: bank.summaries.filter((_, j) => j !== i) })} />
              </div>
              <textarea
                className="textarea h-24 text-sm"
                value={s.text}
                placeholder="Who you are, what you bring, what you want to do next. E.g. Data analyst who turns payment data into clear reports. Hands-on with SQL, Python and Power BI from 3 projects. Keen to bring reporting skills to fintech teams."
                onChange={(e) => set({ summaries: bank.summaries.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)) })}
                aria-label="Summary text"
              />
            </div>
          ))}
          <AddButton
            label={bank.summaries.length ? "Add another version" : "Add a summary"}
            onClick={() => set({ summaries: [...bank.summaries, { label: bank.summaries.length ? "" : "General", text: "" }] })}
          />
        </div>
      </Block>

      {entries("work", Briefcase, "Experience", "Jobs, internships and freelance work", WORK, "Add a job or internship", "Job title, e.g. Marketing Intern")}
      {entries("projects", FolderKanban, "Projects", "Personal, academic and side projects", PROJECTS, "Add a project", "Project name, e.g. Sales Forecast Model")}
      {entries("activities", Users, "Leadership and activities", "Clubs, societies, volunteering roles", ACTIVITIES, "Add an activity", "Role, e.g. Events Lead")}
      {entries("other", Plus, "Other sections", "Anything else: publications, research, competitions… you name the section", OTHER, "Add something else", "Title, e.g. Paper on mobile payments")}

      <Block icon={Layers} title="Skills" hint="Paste a list or add one at a time" count={bank.skills.length} open={open.has("skills")} onToggle={() => toggle("skills")}>
        <SkillsEditor bank={bank} set={set} />
      </Block>

      <Block
        icon={Award}
        title="Education, certifications and awards"
        hint="University, school, courses, certificates and prizes"
        count={bank.credentials.filter((c) => c.name.trim()).length}
        open={open.has("credentials")}
        onToggle={() => toggle("credentials")}
      >
        <div className="space-y-2">
          {bank.credentials.map((c, i) => {
            const upd = (patch: Partial<typeof c>) => set({ credentials: bank.credentials.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
            return (
              <div key={c.id} className="grid gap-2 rounded-xl border border-slate-100 bg-slate-50/50 p-3 sm:grid-cols-[130px_1fr_1fr_110px_auto]">
                <select className="input py-1.5 text-sm" value={c.kind} onChange={(e) => upd({ kind: e.target.value as typeof c.kind })} aria-label="Type">
                  {CRED_KINDS.map((k) => <option key={k}>{k}</option>)}
                </select>
                <input className="input py-1.5 text-sm" value={c.name} placeholder={CRED_HINT[c.kind][0]} onChange={(e) => upd({ name: e.target.value })} aria-label="Name" />
                <input className="input py-1.5 text-sm" value={c.issuer} placeholder={CRED_HINT[c.kind][1]} onChange={(e) => upd({ issuer: e.target.value })} aria-label="School or issuer" />
                <input className="input py-1.5 text-sm" value={c.date} placeholder="2024" onChange={(e) => upd({ date: e.target.value })} aria-label="Date" />
                <RemoveButton onClick={() => set({ credentials: bank.credentials.filter((_, j) => j !== i) })} />
                {c.kind === "Other" && (
                  <input
                    className="input py-1.5 text-sm sm:col-span-5"
                    value={c.other ?? ""}
                    placeholder="What is it? This becomes its heading on your CV, e.g. Diploma or Publications"
                    onChange={(e) => upd({ other: e.target.value })}
                    aria-label="Type name"
                  />
                )}
                <input
                  className="input py-1.5 text-sm sm:col-span-5"
                  value={c.details}
                  placeholder="Details (optional): grade, honours, topics"
                  onChange={(e) => upd({ details: e.target.value })}
                  aria-label="Details"
                />
              </div>
            );
          })}
          <AddButton
            label="Add education or a certificate"
            onClick={() => set({ credentials: [...bank.credentials, { id: newId(), kind: "Degree", name: "", issuer: "", date: "", details: "" }] })}
          />
        </div>
      </Block>

      <Block
        icon={Heart}
        title="Languages and interests"
        hint="Spoken languages, volunteering and interests"
        count={[bank.extras.languages, bank.extras.volunteer, bank.extras.interests].filter((x) => x.trim()).length}
        open={open.has("extras")}
        onToggle={() => toggle("extras")}
      >
        <div className="space-y-3">
          <div>
            <label className="label" htmlFor="x-lang">Languages spoken</label>
            <input id="x-lang" className="input" value={bank.extras.languages} placeholder="English (fluent), Arabic (native)" onChange={(e) => set({ extras: { ...bank.extras, languages: e.target.value } })} />
          </div>
          <div>
            <label className="label" htmlFor="x-vol">Volunteering (one per line)</label>
            <textarea id="x-vol" className="textarea h-20 text-sm" value={bank.extras.volunteer} placeholder="Where, what you did, when" onChange={(e) => set({ extras: { ...bank.extras, volunteer: e.target.value } })} />
          </div>
          <div>
            <label className="label" htmlFor="x-int">Interests</label>
            <input id="x-int" className="input" value={bank.extras.interests} placeholder="Fintech, sustainability, chess" onChange={(e) => set({ extras: { ...bank.extras, interests: e.target.value } })} />
          </div>
        </div>
      </Block>
    </div>
  );
}

// ─── Pieces ─────────────────────────────────────────────────────────────────

export function Block({
  icon: Icon,
  title,
  hint,
  count,
  open,
  onToggle,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  hint: string;
  count: number;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <section className={`card p-0 transition ${open ? "ring-1 ring-brand-100" : ""}`}>
      <button className="flex w-full items-center gap-3 px-4 py-3 text-left sm:px-5 sm:py-4" onClick={onToggle} aria-expanded={open}>
        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${open ? "bg-brand-600 text-white" : "bg-brand-50 text-brand-600"}`}>
          <Icon className="h-4 w-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-slate-900">{title}</span>
          <span className="block truncate text-xs text-slate-500">{hint}</span>
        </span>
        {count > 0 ? (
          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold tabular-nums text-emerald-700">{count}</span>
        ) : (
          <span className="text-xs text-slate-400">Empty</span>
        )}
        <ChevronDown className={`h-5 w-5 shrink-0 text-slate-400 transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <div className="animate-fade-up border-t border-slate-100 px-3.5 py-3 sm:px-5 sm:py-4">{children}</div>}
    </section>
  );
}

function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-slate-200 py-2.5 text-sm font-semibold text-slate-500 transition hover:border-brand-300 hover:text-brand-700"
    >
      <Plus className="h-4 w-4" /> {label}
    </button>
  );
}

function RemoveButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600" onClick={onClick} aria-label="Remove">
      <Trash2 className="h-4 w-4" />
    </button>
  );
}

// ─── Skills ─────────────────────────────────────────────────────────────────

const CAT_TONE: Record<SkillCategory, string> = {
  Languages: "bg-sky-50 text-sky-800 ring-sky-100",
  Frameworks: "bg-brand-50 text-brand-800 ring-brand-100",
  Tools: "bg-amber-50 text-amber-800 ring-amber-100",
  "Domain knowledge": "bg-emerald-50 text-emerald-800 ring-emerald-100",
  "Soft skills": "bg-rose-50 text-rose-800 ring-rose-100",
  Other: "bg-slate-100 text-slate-700 ring-slate-200",
};

/** Skills grouped by category, with "Other" split by the user's own category names. */
function skillGroups(skills: MasterProfile["skills"]): [string, MasterProfile["skills"]][] {
  const groups: [string, MasterProfile["skills"]][] = SKILL_CATEGORIES.filter((c) => c !== "Other").map((c) => [c, skills.filter((k) => k.category === c)]);
  const other = skills.filter((k) => k.category === "Other");
  for (const name of Array.from(new Set(other.map((k) => k.other?.trim() || "Other")))) {
    groups.push([name, other.filter((k) => (k.other?.trim() || "Other") === name)]);
  }
  return groups.filter(([, list]) => list.length > 0);
}

function SkillsEditor({ bank, set }: { bank: MasterProfile; set: (p: Partial<MasterProfile>) => void }) {
  const [text, setText] = useState("");
  const [cat, setCat] = useState<SkillCategory>("Tools");
  const [otherCat, setOtherCat] = useState("");
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  function add(raw: string) {
    const have = new Set(bank.skills.map((k) => k.name.toLowerCase()));
    const fresh = splitSkills(raw).filter((n) => {
      const key = n.toLowerCase();
      if (have.has(key)) return false;
      have.add(key);
      return true;
    });
    if (fresh.length) set({ skills: [...bank.skills, ...fresh.map((name) => ({ name, category: cat, level: "", years: null, other: cat === "Other" ? otherCat.trim() : "" }))] });
    setText("");
  }

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? bank.skills.filter((k) => k.name.toLowerCase().includes(s)) : bank.skills;
  }, [bank.skills, q]);
  const current = bank.skills.find((k) => k.name === editing);
  const update = (name: string, patch: Partial<(typeof bank.skills)[number]>) =>
    set({ skills: bank.skills.map((k) => (k.name === name ? { ...k, ...patch } : k)) });

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          ref={input}
          className="input flex-1"
          value={text}
          placeholder="Type a skill and press Enter, or paste a list: Python, SQL, Power BI…"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault();
              add(text);
            }
          }}
          onPaste={(e) => {
            const t = e.clipboardData.getData("text");
            if (/[,;\n]/.test(t)) {
              e.preventDefault();
              add(t);
            }
          }}
          aria-label="Add skills"
        />
        <select className="input sm:w-44" value={cat} onChange={(e) => setCat(e.target.value as SkillCategory)} aria-label="Category for new skills">
          {SKILL_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
        </select>
        {cat === "Other" && (
          <input className="input sm:w-44" value={otherCat} onChange={(e) => setOtherCat(e.target.value)} placeholder="Category name" aria-label="Your category name" />
        )}
        <button type="button" className="btn-primary" onClick={() => add(text)} disabled={!text.trim()}>
          <Plus className="h-4 w-4" /> Add
        </button>
      </div>

      {bank.skills.length > 15 && (
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input className="input py-1.5 pl-8 text-sm" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${bank.skills.length} skills`} aria-label="Search skills" />
        </div>
      )}

      {current && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 p-3 text-sm">
          <span className="font-semibold text-slate-900">{current.name}</span>
          <select className="input w-auto py-1 text-sm" value={current.category} onChange={(e) => update(current.name, { category: e.target.value as SkillCategory })} aria-label="Category">
            {SKILL_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
          {current.category === "Other" && (
            <input className="input w-40 py-1 text-sm" value={current.other ?? ""} placeholder="Category name" onChange={(e) => update(current.name, { other: e.target.value })} aria-label="Your category name" />
          )}
          <select className="input w-auto py-1 text-sm" value={current.level ?? ""} onChange={(e) => update(current.name, { level: e.target.value })} aria-label="Level">
            {SKILL_LEVELS.map((l) => <option key={l} value={l}>{l || "Level (optional)"}</option>)}
          </select>
          <input
            className="input w-28 py-1 text-sm"
            type="number"
            min={0}
            max={50}
            step={0.5}
            value={current.years ?? ""}
            placeholder="Years"
            onChange={(e) => update(current.name, { years: e.target.value === "" ? null : Number(e.target.value) })}
            aria-label="Years of experience"
          />
          <button type="button" className="btn-ghost ml-auto py-1 text-xs" onClick={() => setEditing(null)}>Done</button>
        </div>
      )}

      {bank.skills.length === 0 ? (
        <p className="text-sm text-slate-400">No skills yet. Paste your full list from LinkedIn or an old CV.</p>
      ) : (
        <div className="space-y-3">
          {skillGroups(shown).map(([c, list]) => {
            return (
              <div key={c}>
                <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {c} <span className="font-normal text-slate-400">{list.length}</span>
                </div>
                <ul className="flex flex-wrap gap-1.5">
                  {list.map((k) => (
                    <li key={k.name} className={`group inline-flex items-center rounded-lg text-xs font-medium ring-1 ${CAT_TONE[k.category]} ${editing === k.name ? "ring-2 ring-brand-400" : ""}`}>
                      <button type="button" className="py-1 pl-2.5 pr-1" onClick={() => setEditing(k.name === editing ? null : k.name)} title="Set category, level or years">
                        {k.name}
                        {(k.level || k.years) && (
                          <span className="ml-1 opacity-60">{[k.level, k.years ? `${k.years}y` : ""].filter(Boolean).join(" · ")}</span>
                        )}
                      </button>
                      <button
                        type="button"
                        className="rounded-r-lg py-1 pl-0.5 pr-1.5 opacity-50 hover:opacity-100"
                        onClick={() => {
                          set({ skills: bank.skills.filter((x) => x.name !== k.name) });
                          if (editing === k.name) setEditing(null);
                        }}
                        aria-label={`Remove ${k.name}`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
          <button type="button" className="text-xs font-medium text-slate-400 hover:text-rose-600" onClick={() => confirm("Remove all skills?") && set({ skills: [] })}>
            Remove all
          </button>
        </div>
      )}
    </div>
  );
}

// ─── Experience and projects ────────────────────────────────────────────────

function EntriesEditor({
  entries,
  onChange,
  kinds,
  addLabel,
  placeholder,
}: {
  entries: BankEntry[];
  onChange: (e: BankEntry[]) => void;
  kinds: BankEntry["kind"][];
  addLabel: string;
  placeholder: string;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const upd = (id: string, patch: Partial<BankEntry>) => onChange(entries.map((e) => (e.id === id ? { ...e, ...patch } : e)));

  return (
    <div className="space-y-2">
      {entries.filter((e) => kinds.includes(e.kind)).map((e) => {
        const isOpen = openId === e.id;
        const bullets = e.bullets.split("\n").filter((l) => l.trim()).length;
        return (
          <div key={e.id} className="rounded-xl border border-slate-100 bg-slate-50/50">
            <button type="button" className="flex w-full items-center gap-3 px-3 py-2.5 text-left" onClick={() => setOpenId(isOpen ? null : e.id)}>
              <span className="rounded-md bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200">{e.kind === "Other" && e.other?.trim() ? e.other : e.kind}</span>
              <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-900">
                {e.title || "Untitled"} {e.org && <span className="font-normal text-slate-500">· {e.org}</span>}
              </span>
              <span className="hidden text-xs text-slate-400 sm:inline">{[e.start, e.end].filter(Boolean).join(" – ")}</span>
              <span className="text-xs text-slate-400">{bullets} bullet{bullets === 1 ? "" : "s"}</span>
              <ChevronDown className={`h-4 w-4 text-slate-400 transition ${isOpen ? "rotate-180" : ""}`} />
            </button>
            {isOpen && (
              <div className="grid gap-2 border-t border-slate-100 p-3 sm:grid-cols-2">
                <select className="input py-1.5 text-sm" value={e.kind} onChange={(ev) => upd(e.id, { kind: ev.target.value as BankEntry["kind"] })} aria-label="Type">
                  {ENTRY_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {k === "Other" ? "Other (name your own section)" : `${k} (goes under ${ENTRY_SECTION[k].toLowerCase()})`}
                    </option>
                  ))}
                </select>
                {e.kind === "Other" && (
                  <input
                    className="input py-1.5 text-sm sm:col-span-2"
                    value={e.other ?? ""}
                    placeholder="Section name on your CV, e.g. Publications, Research, Competitions"
                    onChange={(ev) => upd(e.id, { other: ev.target.value })}
                    aria-label="Section name"
                  />
                )}
                <input className="input py-1.5 text-sm" value={e.title} placeholder={placeholder} onChange={(ev) => upd(e.id, { title: ev.target.value })} aria-label="Title" />
                <input className="input py-1.5 text-sm" value={e.org} placeholder="Company, client or school" onChange={(ev) => upd(e.id, { org: ev.target.value })} aria-label="Organization" />
                <input className="input py-1.5 text-sm" value={e.location} placeholder="Location (optional)" onChange={(ev) => upd(e.id, { location: ev.target.value })} aria-label="Location" />
                <input className="input py-1.5 text-sm" value={e.start} placeholder="Start, e.g. Jan 2023" onChange={(ev) => upd(e.id, { start: ev.target.value })} aria-label="Start" />
                <input className="input py-1.5 text-sm" value={e.end} placeholder="End, e.g. Present" onChange={(ev) => upd(e.id, { end: ev.target.value })} aria-label="End" />
                <textarea
                  className="textarea h-32 text-sm sm:col-span-2"
                  value={e.bullets}
                  placeholder={"One achievement per line, with numbers if you have them.\nBuilt a Python model that cut forecast error by 12%"}
                  onChange={(ev) => upd(e.id, { bullets: ev.target.value })}
                  aria-label="Bullets"
                />
                <input
                  className="input py-1.5 text-sm sm:col-span-2"
                  defaultValue={e.tags.join(", ")}
                  placeholder="Tags (optional): forecasting, python, fintech"
                  onBlur={(ev) => upd(e.id, { tags: splitSkills(ev.target.value) })}
                  aria-label="Tags"
                />
                <div className="flex justify-end sm:col-span-2">
                  <button type="button" className="btn-danger py-1.5 text-xs" onClick={() => onChange(entries.filter((x) => x.id !== e.id))}>
                    <Trash2 className="h-3.5 w-3.5" /> Remove
                  </button>
                </div>
              </div>
            )}
          </div>
        );
      })}
      <AddButton
        label={addLabel}
        onClick={() => {
          const id = newId();
          onChange([...entries, { id, kind: kinds[0], title: "", org: "", location: "", start: "", end: "", bullets: "", tags: [] }]);
          setOpenId(id);
        }}
      />
    </div>
  );
}


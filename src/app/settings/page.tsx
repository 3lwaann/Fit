"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Award,
  BookOpen,
  Briefcase,
  ChevronDown,
  Globe,
  Heart,
  Layers,
  Plus,
  Search,
  Settings as SettingsIcon,
  Sparkles,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import { LoadingBlock, PageHeader, Spinner, useToast } from "@/components/ui";
import { NameForm } from "@/components/ProfileName";
import { getBank, saveBank } from "@/lib/db";
import { useProfileName } from "@/lib/profile";
import {
  CRED_KINDS,
  ENTRY_KINDS,
  SKILL_CATEGORIES,
  SKILL_LEVELS,

  isBankEmpty,
  newId,
  normalizeBank,
  splitSkills,
  type BankEntry,
  type MasterProfile,
  type SkillCategory,
} from "@/lib/bank";

type Section = "identity" | "summaries" | "skills" | "entries" | "credentials" | "extras";

export default function SettingsPage() {
  const toast = useToast();
  const { email } = useProfileName();
  const [bank, setBank] = useState<MasterProfile | null>(null);
  const [saved, setSaved] = useState("");
  const [open, setOpen] = useState<Section | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getBank().then((b) => {
      setBank(b);
      setSaved(JSON.stringify(b));
    });
  }, []);

  const dirty = bank !== null && JSON.stringify(bank) !== saved;

  // Warn before leaving with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  async function save() {
    if (!bank) return;
    setSaving(true);
    try {
      const clean = normalizeBank(bank);
      await saveBank(clean);
      setBank(clean);
      setSaved(JSON.stringify(clean));
      toast("Settings saved");
    } catch (e) {
      toast((e as Error).message, true);
    } finally {
      setSaving(false);
    }
  }

  if (!bank) return <LoadingBlock />;
  const set = (patch: Partial<MasterProfile>) => setBank({ ...bank, ...patch });
  const toggle = (s: Section) => setOpen((o) => (o === s ? null : s));
  const filledEntries = bank.entries.filter((e) => e.title.trim() || e.bullets.trim()).length;

  return (
    <div className="mx-auto max-w-4xl pb-24">
      <PageHeader icon={SettingsIcon} title="Account settings" subtitle="Your account and an optional Master Profile." />

      {/* Account */}
      <section className="card mb-6">
        <h2 className="mb-3 flex items-center gap-2 font-semibold text-slate-900">
          <UserRound className="h-4 w-4 text-brand-600" /> Account
        </h2>
        <NameForm />
        <p className="mt-3 text-xs text-slate-400">Signed in as {email}</p>
      </section>

      {/* Master Profile intro */}
      <section className="mb-3 overflow-hidden rounded-2xl border border-violet-100 bg-gradient-to-br from-violet-50 via-white to-brand-50/60 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="max-w-2xl">
            <h2 className="flex items-center gap-2 font-semibold text-slate-900">
              <Sparkles className="h-4 w-4 text-violet-600" /> Master Profile
              <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-500 ring-1 ring-slate-200">Optional</span>
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Keep everything that doesn&apos;t fit on a one-page CV: more skills, side projects, extra roles and courses. When you tailor
              your resume, the AI picks only what fits that job. Leave it empty and the app uses just your resume.
            </p>
          </div>
          <div className="flex gap-2 text-center text-xs">
            <Stat n={bank.skills.length} label="skills" />
            <Stat n={filledEntries} label="roles & projects" />
          </div>
        </div>
      </section>

      <div className="space-y-3">
        <Block
          icon={Globe}
          title="Identity and links"
          hint="Headline, location and links"
          count={[bank.identity.headline, bank.identity.location, bank.identity.linkedin, bank.identity.github, bank.identity.portfolio].filter((x) => x.trim()).length}
          open={open === "identity"}
          onToggle={() => toggle("identity")}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            {(
              [
                ["headline", "Headline", "Data analyst focused on fintech"],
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
          title="Summary versions"
          hint="Reusable summaries the AI can adapt"
          count={bank.summaries.filter((s) => s.text.trim()).length}
          open={open === "summaries"}
          onToggle={() => toggle("summaries")}
        >
          <div className="space-y-3">
            {bank.summaries.map((s, i) => (
              <div key={i} className="rounded-xl border border-slate-100 bg-slate-50/50 p-3">
                <div className="mb-2 flex gap-2">
                  <input
                    className="input py-1.5 text-sm font-semibold"
                    value={s.label}
                    placeholder="Label, e.g. Data focus"
                    onChange={(e) => set({ summaries: bank.summaries.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })}
                    aria-label="Summary label"
                  />
                  <RemoveButton onClick={() => set({ summaries: bank.summaries.filter((_, j) => j !== i) })} />
                </div>
                <textarea
                  className="textarea h-24 text-sm"
                  value={s.text}
                  placeholder="2 or 3 sentences about you for this kind of role."
                  onChange={(e) => set({ summaries: bank.summaries.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)) })}
                  aria-label="Summary text"
                />
              </div>
            ))}
            <AddButton
              label="Add a summary"
              onClick={() => set({ summaries: [...bank.summaries, { label: bank.summaries.length ? "" : "General", text: "" }] })}
            />
          </div>
        </Block>

        <Block
          icon={Layers}
          title="Skills bank"
          hint="Paste a list or add tags. 100+ is fine."
          count={bank.skills.length}
          open={open === "skills"}
          onToggle={() => toggle("skills")}
        >
          <SkillsEditor bank={bank} set={set} />
        </Block>

        <Block
          icon={Briefcase}
          title="Experience and project vault"
          hint="Roles, freelance, projects and activities not on your CV"
          count={filledEntries}
          open={open === "entries"}
          onToggle={() => toggle("entries")}
        >
          <EntriesEditor entries={bank.entries} onChange={(entries) => set({ entries })} />
        </Block>

        <Block
          icon={Award}
          title="Education, certifications and awards"
          hint="Extra degrees, bootcamps, courses and credentials"
          count={bank.credentials.filter((c) => c.name.trim()).length}
          open={open === "credentials"}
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
                  <input className="input py-1.5 text-sm" value={c.name} placeholder="Name, e.g. Google Data Analytics" onChange={(e) => upd({ name: e.target.value })} aria-label="Name" />
                  <input className="input py-1.5 text-sm" value={c.issuer} placeholder="School or issuer" onChange={(e) => upd({ issuer: e.target.value })} aria-label="Issuer" />
                  <input className="input py-1.5 text-sm" value={c.date} placeholder="2024" onChange={(e) => upd({ date: e.target.value })} aria-label="Date" />
                  <RemoveButton onClick={() => set({ credentials: bank.credentials.filter((_, j) => j !== i) })} />
                  <input
                    className="input py-1.5 text-sm sm:col-span-5"
                    value={c.details}
                    placeholder="Details (optional): grade, topics, what you built"
                    onChange={(e) => upd({ details: e.target.value })}
                    aria-label="Details"
                  />
                </div>
              );
            })}
            <AddButton
              label="Add education or credential"
              onClick={() => set({ credentials: [...bank.credentials, { id: newId(), kind: "Course", name: "", issuer: "", date: "", details: "" }] })}
            />
          </div>
        </Block>

        <Block
          icon={Heart}
          title="Interests and extras"
          hint="Languages, volunteering and interests"
          count={[bank.extras.languages, bank.extras.volunteer, bank.extras.interests].filter((x) => x.trim()).length}
          open={open === "extras"}
          onToggle={() => toggle("extras")}
        >
          <div className="space-y-3">
            <div>
              <label className="label" htmlFor="x-lang">Languages spoken</label>
              <input id="x-lang" className="input" value={bank.extras.languages} placeholder="English (fluent), Arabic (native)" onChange={(e) => set({ extras: { ...bank.extras, languages: e.target.value } })} />
            </div>
            <div>
              <label className="label" htmlFor="x-vol">Volunteering</label>
              <textarea id="x-vol" className="textarea h-20 text-sm" value={bank.extras.volunteer} placeholder="Where, what you did, when" onChange={(e) => set({ extras: { ...bank.extras, volunteer: e.target.value } })} />
            </div>
            <div>
              <label className="label" htmlFor="x-int">Interests and domains</label>
              <input id="x-int" className="input" value={bank.extras.interests} placeholder="Fintech, sustainability, chess" onChange={(e) => set({ extras: { ...bank.extras, interests: e.target.value } })} />
            </div>
          </div>
        </Block>
      </div>

      {isBankEmpty(bank) && (
        <p className="mt-4 text-center text-xs text-slate-400">Nothing here yet. That&apos;s fine: tailoring uses your resume on its own.</p>
      )}

      {/* Save bar */}
      {dirty && (
        <div className="fixed inset-x-0 bottom-20 z-30 flex justify-center px-4 md:bottom-6">
          <div className="flex animate-fade-up items-center gap-3 rounded-2xl border border-slate-200 bg-white/95 px-4 py-2.5 shadow-lift backdrop-blur">
            <span className="text-sm text-slate-600">Unsaved changes</span>
            <button className="btn-ghost py-1.5 text-sm" onClick={() => setBank(JSON.parse(saved))} disabled={saving}>
              Discard
            </button>
            <button className="btn-primary py-1.5" onClick={save} disabled={saving}>
              {saving && <Spinner />} Save
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Pieces ─────────────────────────────────────────────────────────────────

function Stat({ n, label }: { n: number; label: string }) {
  return (
    <div className="rounded-xl bg-white px-3 py-2 ring-1 ring-slate-100">
      <div className="text-lg font-bold tabular-nums text-slate-900">{n}</div>
      <div className="text-slate-500">{label}</div>
    </div>
  );
}

function Block({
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
      <button className="flex w-full items-center gap-3 px-5 py-4 text-left" onClick={onToggle} aria-expanded={open}>
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${open ? "bg-brand-600 text-white" : "bg-brand-50 text-brand-600"}`}>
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
      {open && <div className="animate-fade-up border-t border-slate-100 px-5 py-4">{children}</div>}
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
  Frameworks: "bg-violet-50 text-violet-800 ring-violet-100",
  Tools: "bg-amber-50 text-amber-800 ring-amber-100",
  "Domain knowledge": "bg-emerald-50 text-emerald-800 ring-emerald-100",
  "Soft skills": "bg-rose-50 text-rose-800 ring-rose-100",
  Other: "bg-slate-100 text-slate-700 ring-slate-200",
};

function SkillsEditor({ bank, set }: { bank: MasterProfile; set: (p: Partial<MasterProfile>) => void }) {
  const [text, setText] = useState("");
  const [cat, setCat] = useState<SkillCategory>("Tools");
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
    if (fresh.length) set({ skills: [...bank.skills, ...fresh.map((name) => ({ name, category: cat, level: "", years: null }))] });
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
          {SKILL_CATEGORIES.map((c) => {
            const list = shown.filter((k) => k.category === c);
            if (!list.length) return null;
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

function EntriesEditor({ entries, onChange }: { entries: BankEntry[]; onChange: (e: BankEntry[]) => void }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const upd = (id: string, patch: Partial<BankEntry>) => onChange(entries.map((e) => (e.id === id ? { ...e, ...patch } : e)));

  return (
    <div className="space-y-2">
      {entries.map((e) => {
        const isOpen = openId === e.id;
        const bullets = e.bullets.split("\n").filter((l) => l.trim()).length;
        return (
          <div key={e.id} className="rounded-xl border border-slate-100 bg-slate-50/50">
            <button type="button" className="flex w-full items-center gap-3 px-3 py-2.5 text-left" onClick={() => setOpenId(isOpen ? null : e.id)}>
              <span className="rounded-md bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200">{e.kind}</span>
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
                  {ENTRY_KINDS.map((k) => <option key={k}>{k}</option>)}
                </select>
                <input className="input py-1.5 text-sm" value={e.title} placeholder="Title, e.g. Sales Forecast Model or Marketing Intern" onChange={(ev) => upd(e.id, { title: ev.target.value })} aria-label="Title" />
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
        label="Add a role, project or activity"
        onClick={() => {
          const id = newId();
          onChange([...entries, { id, kind: "Project", title: "", org: "", location: "", start: "", end: "", bullets: "", tags: [] }]);
          setOpenId(id);
        }}
      />
    </div>
  );
}


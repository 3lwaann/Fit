"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CalendarClock, ExternalLink, MessageSquare, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { OUTREACH_SQL, OutreachSetupError, PHOTO_SQL, addOutreach, deleteOutreach, listJobs, listOutreach, photosAvailable, post, updateOutreach } from "@/lib/db";
import { followUp, addDays } from "@/lib/board";
import {
  EMPTY_OUTREACH,
  OUTREACH_GOALS,
  OUTREACH_STATUSES,
  cleanProfileUrl,
  dueState,
  nameFromProfileUrl,
  outreachFunnel,
  outreachKey,
  setStatus,
  statusLabel,
  withSaved,
  type Outreach,
  type OutreachInput,
  type OutreachStatus,
} from "@/lib/outreach";
import { findProfileUrl, fitsSlug, readProfile } from "@/lib/profilePaste";
import type { PersonResult } from "@/lib/personFind";
import { findPhotos, shrinkPhoto } from "@/lib/personPhoto";
import { EmptyState, Modal, PageHeader, Spinner, useToast } from "@/components/ui";
import { SetupTable } from "@/components/SetupTable";
import { DatePicker } from "@/components/DatePicker";
import { Select } from "@/components/Select";
import { StatStrip } from "@/components/tracker/InsightsBar";
import { TrackerSkeleton } from "@/components/tracker/Skeleton";
import { FOLLOW_STYLE, short, when } from "@/components/tracker/shared";
import { today as todayFn } from "@/components/JobForm";

/** Their photo, or their first letter when there is none. */
function Face({ o }: { o: Pick<OutreachInput, "person" | "photo"> }) {
  if (o.photo?.startsWith("data:image/")) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={o.photo} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover" />;
  }
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-semibold text-brand-600" aria-hidden>
      {(o.person.trim()[0] ?? "?").toUpperCase()}
    </span>
  );
}

const COPY_HINT = "A link only gives the name. For their role and company, open their profile, press Ctrl+A, then Ctrl+C, and paste here.";

// Google refused the web search. Leave it a day before trying again, so nobody waits for nothing.
const SEARCH_OFF = "outreach-search-off";
const searchIsOff = () => {
  try {
    return Date.now() < Number(localStorage.getItem(SEARCH_OFF));
  } catch {
    return false;
  }
};
const markSearchOff = () => {
  try {
    localStorage.setItem(SEARCH_OFF, String(Date.now() + 86_400_000));
  } catch {
    /* private window: it just tries again next time */
  }
};

const STATUS_STYLE: Record<OutreachStatus, string> = {
  "To send": "bg-white text-slate-500 ring-1 ring-slate-200",
  Sent: "bg-brand-50 text-brand-600",
  Replied: "bg-accent-50 text-accent-700",
  "Call set": "bg-amber-50 text-amber-700",
  Referred: "bg-emerald-50 text-emerald-700",
};
const statusOptions = (now: OutreachStatus) => withSaved<OutreachStatus>(OUTREACH_STATUSES, now).map((value) => ({ value, label: statusLabel(value) }));
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");

type Filter = "all" | "due" | OutreachStatus;

function FollowChip({ o, today }: { o: Outreach; today: string }) {
  const f = followUp(o.follow_up, today);
  if (f.state === "none" || !["Sent", "Replied", "Call set"].includes(o.status)) return <span className="text-slate-300">–</span>;
  return (
    <span className={`inline-flex items-center gap-1 rounded px-1.5 font-mono text-xs ${FOLLOW_STYLE[f.state]}`}>
      <CalendarClock className="h-3 w-3" aria-hidden />
      {f.state === "overdue" ? `${Math.abs(f.days)}d late` : f.state === "today" ? "today" : short(o.follow_up)}
    </span>
  );
}

function OutreachForm({
  value,
  editing,
  busy,
  onChange,
  onSave,
  onCancel,
}: {
  value: OutreachInput;
  editing: boolean;
  busy: boolean;
  onChange: (v: OutreachInput) => void;
  onSave: () => void;
  onCancel: () => void;
}) {
  const set = <K extends keyof OutreachInput>(k: K, v: OutreachInput[K]) => onChange({ ...value, [k]: v });
  const [found, setFound] = useState<string | null>(null);
  const [looking, setLooking] = useState(false);
  const [match, setMatch] = useState<Extract<PersonResult, { status: "found" }> | null>(null);
  const latest = useRef(value);
  latest.current = value;
  // The link last searched, so leaving the box doesn't search again. Null once the form is closed.
  const asked = useRef<string | null>(cleanProfileUrl(value.profile_url));
  useEffect(() => {
    asked.current ??= "";
    return () => void (asked.current = null);
  }, []);

  /** Suggests a role and company from a web search, for a link on its own. Only fills empty boxes. */
  const look = async ({ profile_url: url, person: name, headline, company }: OutreachInput) => {
    if (!findProfileUrl(url) || !name || url === asked.current || (headline && company)) return;
    asked.current = url;
    setMatch(null);
    if (searchIsOff()) return setFound(COPY_HINT);
    setFound(null);
    setLooking(true);
    const r = await post<PersonResult>("/api/person", { url, name }).catch(() => null);
    if (asked.current !== url) return; // closed, or another person by now
    setLooking(false);
    const now = latest.current;
    if (r?.status === "off") markSearchOff();
    if (r?.status !== "found") {
      return setFound(r?.status === "off" ? COPY_HINT : `${r ? "The web search found no clear match" : "The web search didn't work this time"}. Copy their profile and paste it here instead.`);
    }
    onChange({ ...now, headline: now.headline || r.role, company: now.company || r.company });
    setMatch(r);
  };
  const [photoState, setPhotoState] = useState<"" | "getting" | "failed" | "missing">("");
  const [choices, setChoices] = useState<string[]>([]);
  const photoTurn = useRef(0);
  /** Gets a picture ready and puts it on the form, unless another person was pasted meanwhile. */
  const takePhoto = async (get: () => Promise<string | null>) => {
    const turn = ++photoTurn.current;
    setPhotoState("getting");
    setChoices([]);
    const tooLong = new Promise<null>((done) => setTimeout(() => done(null), 8_000));
    const photo = await Promise.race([get().then((src) => (src ? shrinkPhoto(src) : null)), tooLong]).catch(() => null);
    if (turn !== photoTurn.current || asked.current === null) return;
    setPhotoState(photo ? "" : "failed");
    if (photo) onChange({ ...latest.current, photo });
  };
  const dropPhoto = () => {
    photoTurn.current++;
    setPhotoState("");
    setChoices([]);
  };
  /** Through our server first. If LinkedIn turns that away, straight from this browser. */
  const load = async (url: string) => (await post<{ photo: string | null }>("/api/photo", { url }).catch(() => null))?.photo ?? url;
  /** Unsure whose is whose: shows the ones that really load, to pick from. */
  const offerPhotos = async (urls: string[]) => {
    const turn = ++photoTurn.current;
    setPhotoState("getting");
    const tooLong = new Promise<string>((done) => setTimeout(() => done(""), 8_000));
    const all = await Promise.all(urls.map((u) => Promise.race([load(u).then((src) => shrinkPhoto(src)), tooLong]).catch(() => "")));
    if (turn !== photoTurn.current || asked.current === null) return;
    const good = all.filter(Boolean);
    setChoices(good);
    setPhotoState(good.length ? "" : "failed");
  };

  /** Takes a link. What came from the link before it goes, so two people never mix. */
  const takeLink = (url: string) => {
    const before = asked.current;
    const next = { ...value, profile_url: url };
    if (before && url !== before) {
      if (value.person === nameFromProfileUrl(before)) next.person = "";
      if (match && value.headline === match.role) next.headline = "";
      if (match && value.company === match.company) next.company = "";
      if (value.photo) next.photo = "";
      dropPhoto();
      asked.current = "";
      setLooking(false);
      setMatch(null);
      setFound(null);
    }
    next.person ||= nameFromProfileUrl(url);
    onChange(next);
    if (findProfileUrl(url) && !next.person) return setFound("This kind of link has no name in it. Open their profile, press Ctrl+A, then Ctrl+C, and paste here. The link is kept.");
    look(next);
  };
  /** Fills in what a copied profile says. True when it was one. */
  const fill = (text: string, html = "") => {
    const p = readProfile(text, html, value.profile_url);
    if (!p) return false;
    asked.current = p.profile_url || value.profile_url;
    setLooking(false);
    setMatch(null);
    onChange({ ...value, person: p.person, headline: p.headline || value.headline, company: p.company || value.company, profile_url: p.profile_url || value.profile_url, ...(value.photo && p.person !== value.person ? { photo: "" } : {}) });
    dropPhoto();
    const pics = findPhotos(html, p.person);
    if (pics.url) takePhoto(() => load(pics.url));
    else if (pics.options.length) offerPhotos(pics.options);
    else if (!value.photo || p.person !== value.person) setPhotoState("missing");
    const got = [p.person && "name", p.headline && "role", p.company && "company", p.profile_url && "link"].filter(Boolean);
    setFound(`Filled in ${got.length > 1 ? `${got.slice(0, -1).join(", ")} and ${got[got.length - 1]}` : got[0]}. Have a quick look.`);
    const slug = (p.profile_url || value.profile_url).match(/\/in\/([^/?#]+)/)?.[1] ?? "";
    if (nameFromProfileUrl(`linkedin.com/in/${slug}`) && !fitsSlug(p.person, slug)) setFound(`This reads as ${p.person}, but the link is for ${nameFromProfileUrl(`linkedin.com/in/${slug}`)}. Check that it is the right person.`);
    return true;
  };
  const base = value.follow_up && value.follow_up >= todayFn() ? value.follow_up : todayFn();
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSave();
      }}
    >
      <div>
        <label className="label" htmlFor="o-url">LinkedIn link or copied profile</label>
        <input
          id="o-url"
          className="input"
          placeholder="Paste here"
          autoFocus={!editing}
          aria-describedby="o-url-hint"
          value={value.profile_url}
          onChange={(e) => set("profile_url", e.target.value)}
          onPaste={(e) => {
            const text = e.clipboardData.getData("text/plain");
            // A picture on its own, from "Copy image".
            const file = Array.from(e.clipboardData.files).find((f) => f.type.startsWith("image/"));
            if (file && !text.trim()) {
              e.preventDefault();
              const src = URL.createObjectURL(file);
              takePhoto(async () => src).finally(() => URL.revokeObjectURL(src));
              return;
            }
            if (fill(text, e.clipboardData.getData("text/html"))) return e.preventDefault();
            setFound(null);
            const url = findProfileUrl(text);
            if (url) {
              e.preventDefault();
              takeLink(url);
            } else if (/\n/.test(text.trim())) {
              e.preventDefault();
              setFound("That doesn't look like a profile. Copy from their name down to their company.");
            }
          }}
          onBlur={() => takeLink(cleanProfileUrl(value.profile_url))}
        />
        <p id="o-url-hint" className="mt-1 text-xs text-slate-500" aria-live="polite">
          {looking ? (
            <span className="inline-flex items-center gap-1.5"><Spinner /> Searching the web for their role and company</span>
          ) : match ? (
            <>
              {match.exact ? "Suggested from a web search. It can be out of date, so check it." : "Suggested from a web search by name. It may be someone else, so check it."}{" "}
              {match.sources.map((s) => (
                <a key={s.uri} href={s.uri} target="_blank" rel="noreferrer" className="mr-2 font-semibold text-brand-600 hover:underline">{s.title}</a>
              ))}
            </>
          ) : (
            found ?? "On their profile press Ctrl+A, then Ctrl+C, and paste here. That fills in their name, role and company."
          )}
          {!looking && findProfileUrl(value.profile_url) && !(value.person && value.headline && value.company) && (
            <a href={cleanProfileUrl(value.profile_url)} target="_blank" rel="noreferrer" className="ml-1.5 inline-flex items-center gap-1 font-semibold text-brand-600 hover:underline">
              Open profile <ExternalLink className="h-3 w-3" aria-hidden />
            </a>
          )}
        </p>
        {choices.length > 0 && (
          <div className="mt-2 text-xs text-slate-500">
            Which one is their photo?
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              {choices.map((url, i) => (
                <button key={url} type="button" aria-label={`Photo ${i + 1}`} className="rounded-full ring-brand-400 ring-offset-2 transition hover:ring-2 focus-visible:ring-2" onClick={() => {
                  set("photo", url);
                  setChoices([]);
                }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={url} alt="" className="h-11 w-11 rounded-full bg-brand-50 object-cover" />
                </button>
              ))}
              <button type="button" className="btn-ghost px-2 py-1 text-xs" onClick={() => setChoices([])}>None of these</button>
            </div>
          </div>
        )}
        {!choices.length && (value.photo || photoState) && (
          <div className="mt-2 flex items-center gap-2 text-xs text-slate-500" aria-live="polite">
            {photoState === "getting" ? (
              <><Spinner /> Getting their photo</>
            ) : photoState ? (
              `${photoState === "failed" ? "LinkedIn didn't let the photo load" : "There was no photo in what you copied"}. On their profile, right-click the photo, choose Copy image, and paste it in the box above.`
            ) : (
              <>
                <Face o={value} /> Photo added
                <button type="button" className="btn-ghost px-2 py-1 text-xs" onClick={() => set("photo", "")}>Remove</button>
              </>
            )}
          </div>
        )}
        {/* Google's own markup, kept in a frame that can't run scripts or touch this page. */}
        {match?.suggestions && (
          <iframe title="Google searches used" sandbox="allow-popups allow-popups-to-escape-sandbox" srcDoc={`<base target="_blank">${match.suggestions}`} className="mt-2 h-14 w-full border-0" />
        )}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="o-person">Name</label>
          <input id="o-person" className="input" required value={value.person} onChange={(e) => set("person", e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="o-head">Their role</label>
          <input id="o-head" className="input" placeholder="Talent Partner" value={value.headline} onChange={(e) => set("headline", e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="o-co">Company</label>
          <input id="o-co" className="input" value={value.company} onChange={(e) => set("company", e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="o-goal">Goal</label>
          <Select id="o-goal" value={value.goal} options={withSaved<string>(OUTREACH_GOALS, value.goal)} onChange={(v) => set("goal", v)} />
        </div>
        <div>
          <label className="label" htmlFor="o-status">Status</label>
          <Select id="o-status" value={value.status} options={statusOptions(value.status)} styles={STATUS_STYLE} onChange={(v) => onChange({ ...value, ...setStatus(value, v, todayFn()) })} />
        </div>
        <div>
          <label className="label" htmlFor="o-sent">Date sent</label>
          <DatePicker id="o-sent" value={value.date_sent} onChange={(v) => set("date_sent", v)} />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="o-fu">Follow up on</label>
        <div className="flex flex-wrap items-center gap-2">
          <DatePicker id="o-fu" className="w-auto min-w-[10rem]" value={value.follow_up} onChange={(v) => set("follow_up", v)} />
          {[3, 7].map((n) => (
            <button key={n} type="button" className="btn-secondary px-3 py-2 font-mono text-xs" onClick={() => set("follow_up", addDays(base, n))}>
              +{n}d
            </button>
          ))}
          {value.follow_up && (
            <button type="button" className="btn-ghost px-2 text-xs" onClick={() => set("follow_up", null)}>Clear</button>
          )}
        </div>
      </div>
      <div>
        <label className="label" htmlFor="o-msg">What you wrote</label>
        <textarea id="o-msg" className="input h-24" placeholder="Paste your message so you remember what you said." value={value.message} onChange={(e) => set("message", e.target.value)} />
      </div>
      <div>
        <label className="label" htmlFor="o-notes">Notes</label>
        <textarea id="o-notes" className="input h-20" placeholder="Replies, next steps, who they know…" value={value.notes} onChange={(e) => set("notes", e.target.value)} />
      </div>
      <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
        <button type="button" className="btn-secondary" onClick={onCancel}>Cancel</button>
        <button className="btn-primary" disabled={busy || photoState === "getting" || !value.person.trim()}>
          {busy && <Spinner />} {busy ? "Saving" : editing ? "Save changes" : "Add"}
        </button>
      </div>
    </form>
  );
}

export default function OutreachPage() {
  const toast = useToast();
  const [rows, setRows] = useState<Outreach[] | null>(null);
  const [setup, setSetup] = useState(false);
  const [companies, setCompanies] = useState<Set<string>>(new Set());
  const [form, setForm] = useState<{ id: string | null; value: OutreachInput } | null>(null);
  const [busy, setBusy] = useState(false);
  const [photoSetup, setPhotoSetup] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const searchRef = useRef<HTMLInputElement>(null);
  const today = useMemo(() => todayFn(), []);

  const reload = useCallback(async () => {
    try {
      setRows(await listOutreach());
      setSetup(false);
    } catch (e) {
      if (e instanceof OutreachSetupError) {
        setSetup(true);
        setRows([]);
      } else {
        toast((e as Error).message, true);
        setRows((r) => r ?? []);
      }
    }
  }, [toast]);

  useEffect(() => {
    reload();
    // Which companies you have already applied to, to tag people who work there.
    listJobs()
      .then((jobs) => setCompanies(new Set(jobs.filter((j) => j.status === "Applied" && j.company.trim()).map((j) => norm(j.company)))))
      .catch(() => {});
  }, [reload]);

  const openNew = useCallback(() => setForm({ id: null, value: { ...EMPTY_OUTREACH, status: "Sent", date_sent: todayFn() } }), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.metaKey || e.ctrlKey || e.altKey || form || el.closest("input, textarea, select, [contenteditable]")) return;
      if (e.key === "/") {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === "n" && !setup) {
        e.preventDefault();
        openNew();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [form, setup, openNew]);

  const list = rows ?? [];
  const f = useMemo(() => outreachFunnel(list, today), [list, today]);
  const counts = useMemo(() => {
    const c: Record<string, number> = { all: list.length, due: list.filter((o) => dueState(o, today) !== "none").length };
    for (const s of ["To send", ...OUTREACH_STATUSES]) c[s] = list.filter((o) => o.status === s).length;
    return c;
  }, [list, today]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return list.filter(
      (o) =>
        (filter === "all" || (filter === "due" ? dueState(o, today) !== "none" : o.status === filter)) &&
        (!q || [o.person, o.headline, o.company, o.goal, o.message, o.notes].some((v) => v.toLowerCase().includes(q))),
    );
  }, [list, query, filter, today]);

  async function quick(o: Outreach, patch: Partial<OutreachInput>) {
    const next = { ...o, ...patch };
    setRows((r) => r?.map((x) => (x.id === o.id ? next : x)) ?? null);
    try {
      await updateOutreach(o.id, next);
    } catch (e) {
      toast((e as Error).message, true);
      await reload();
    }
  }

  async function save() {
    if (!form) return;
    const value = { ...form.value, person: form.value.person.trim(), profile_url: cleanProfileUrl(form.value.profile_url) };
    if (!form.id && list.some((o) => outreachKey(o) === outreachKey(value))) {
      toast(`You already have ${value.person} at ${value.company || "that company"}. Edit that one instead.`, true);
      return;
    }
    setBusy(true);
    try {
      if (form.id) await updateOutreach(form.id, value);
      else await addOutreach(value);
      toast(form.id ? "Saved" : `Added ${value.person}`);
      setForm(null);
      await reload();
    } catch (e) {
      toast((e as Error).message, true);
    } finally {
      setBusy(false);
    }
  }

  async function remove(o: Outreach) {
    if (!confirm(`Delete ${o.person}?`)) return;
    setRows((r) => r?.filter((x) => x.id !== o.id) ?? null);
    try {
      await deleteOutreach(o.id);
      toast("Deleted");
    } catch (e) {
      toast((e as Error).message, true);
      await reload();
    }
  }

  if (!rows) return <TrackerSkeleton />;

  const filters: { value: Filter; label: string }[] = [
    { value: "all", label: "All" },
    { value: "due", label: "Needs follow-up" },
    ...(["To send", ...OUTREACH_STATUSES] as OutreachStatus[]).map((s) => ({ value: s as Filter, label: statusLabel(s) })),
  ];

  return (
    <div>
      <PageHeader
        eyebrow="LinkedIn"
        title="Outreach"
        subtitle="The people you message, and where each chat stands."
        actions={
          !setup && (
            <button className="btn-primary" onClick={openNew} aria-keyshortcuts="n">
              <Plus className="h-3.5 w-3.5" /> Add message
            </button>
          )
        }
      />

      {setup ? (
        <SetupTable title="Add the outreach table" text="Your database needs one new table before outreach can be saved. It takes about a minute." sql={OUTREACH_SQL} onRetry={reload} />
      ) : list.length === 0 ? (
        <EmptyState
          icon={MessageSquare}
          title="No messages yet"
          text="Add each person you DM on LinkedIn. Copy their profile, paste it, and the details fill in."
          action={
            <button className="btn-primary" onClick={openNew}>
              <Plus className="h-3.5 w-3.5" /> Add your first message
            </button>
          }
        />
      ) : (
        <>
          <StatStrip
            label="Outreach summary"
            items={[
              { label: "Messages sent", value: String(f.sent), note: f.toSend ? `${f.toSend} to send` : "so far" },
              { label: "Reply rate", value: f.sent ? `${f.replyRate}%` : "–", note: "wrote back" },
              { label: "Calls set", value: String(f.calls), note: "booked" },
              { label: "Follow-ups due", value: String(f.due), note: f.due ? "today or late" : "all clear", alert: f.due > 0 },
            ]}
          />

          <div className="mb-3 flex flex-col gap-2 lg:mb-4 lg:flex-row lg:items-center lg:justify-between lg:gap-3">
            <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
              {filters
                .filter((x) => x.value === "all" || counts[x.value] > 0)
                .map((x) => (
                  <button
                    key={x.value}
                    onClick={() => setFilter(x.value)}
                    aria-pressed={filter === x.value}
                    className={`flex shrink-0 items-center gap-2 rounded-full px-3 py-1 text-sm font-semibold transition sm:px-4 sm:py-2 ${
                      filter === x.value ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                    }`}
                  >
                    {x.label}
                    <span className={`tabular-nums text-xs ${filter === x.value ? "text-brand-200" : "text-slate-500"}`}>{counts[x.value]}</span>
                  </button>
                ))}
            </div>
            <div className="relative lg:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <input
                ref={searchRef}
                type="search"
                className="input pl-9 md:pr-8"
                placeholder="Search people…"
                aria-label="Search people"
                aria-keyshortcuts="/"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === "Escape" && (setQuery(""), e.currentTarget.blur())}
              />
              <kbd className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded border border-slate-200 px-2 font-mono text-xs text-slate-500 md:block">/</kbd>
            </div>
          </div>

          {shown.length === 0 ? (
            <div className="card py-10 text-center text-sm text-slate-500">No one matches. Try clearing the search or filter.</div>
          ) : (
            <>
              <div className="card hidden overflow-x-auto p-0 md:block">
                <table className="w-full min-w-[720px] table-fixed text-sm [&_td:first-child]:pl-6 [&_th:first-child]:pl-6">
                  <colgroup>
                    <col />
                    <col className="hidden w-[9rem] lg:table-column" />
                    <col className="w-[8rem]" />
                    <col className="w-[10.5rem]" />
                    <col className="w-[8rem]" />
                    <col className="w-[4.75rem]" />
                  </colgroup>
                  <thead className="bg-slate-50/80">
                    <tr className="text-left text-xs font-semibold text-slate-500">
                      <th className="px-4 py-3">Person</th>
                      <th className="hidden px-4 py-3 lg:table-cell">Goal</th>
                      <th className="px-4 py-3">Sent</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Follow up</th>
                      <th className="px-3 py-3"><span className="sr-only">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((o) => {
                      const w = when(o.date_sent);
                      return (
                        <tr
                          key={o.id}
                          onClick={(e) => !(e.target as HTMLElement).closest("button, a, select, input") && setForm({ id: o.id, value: o })}
                          className="group cursor-pointer border-t border-slate-100 hover:bg-slate-50/60"
                        >
                          <td className="px-4 py-4">
                            <div className="flex items-center gap-3">
                              <Face o={o} />
                              <div className="min-w-0 flex-1">
                                <div className="flex min-w-0 items-center gap-2 font-semibold text-slate-900">
                                  <span className="truncate">{o.person}</span>
                                  {o.profile_url && (
                                    <a href={o.profile_url} target="_blank" rel="noopener noreferrer" className="shrink-0 text-slate-500 hover:text-brand-600" aria-label={`Open ${o.person} on LinkedIn`}>
                                      <ExternalLink className="h-3.5 w-3.5" />
                                    </a>
                                  )}
                                  {o.company && companies.has(norm(o.company)) && (
                                    <span className="shrink-0 rounded bg-brand-50 px-1.5 text-xs font-semibold text-brand-600" title="You have applied here">Applied here</span>
                                  )}
                                </div>
                                <div className="truncate text-xs text-slate-500">{[o.headline, o.company].filter(Boolean).join(" at ") || "No details"}</div>
                              </div>
                            </div>
                          </td>
                          <td className="hidden truncate px-4 py-4 text-slate-500 lg:table-cell">{o.goal}</td>
                          <td className="whitespace-nowrap px-4 py-4">
                            <div className="font-mono text-slate-900">{o.date_sent ? short(o.date_sent) : "–"}</div>
                            <div className="font-mono text-xs text-slate-500">{w.ago}</div>
                          </td>
                          <td className="px-4 py-4">
                            <Select pill value={o.status} options={statusOptions(o.status)} styles={STATUS_STYLE} aria-label={`Status for ${o.person}`} onChange={(s) => quick(o, setStatus(o, s, today))} />
                          </td>
                          <td className="px-4 py-4"><FollowChip o={o} today={today} /></td>
                          <td className="px-2 py-4">
                            <div className="flex justify-end gap-0.5 opacity-60 transition group-hover:opacity-100 focus-within:opacity-100">
                              <button className="btn-ghost px-2" aria-label={`Edit ${o.person}`} onClick={() => setForm({ id: o.id, value: o })}>
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button className="btn-ghost px-2 hover:text-red-600" aria-label={`Delete ${o.person}`} onClick={() => remove(o)}>
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200/70 bg-alu-50 md:hidden">
                {shown.map((o) => (
                  <li key={o.id} className="flex items-center gap-3 px-3 py-3">
                    <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => setForm({ id: o.id, value: o })}>
                      <Face o={o} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-slate-900">{o.person}</span>
                        <span className="block truncate text-xs text-slate-500">{[o.headline, o.company].filter(Boolean).join(" at ") || "No details"}</span>
                        <span className="mt-0.5 block"><FollowChip o={o} today={today} /></span>
                      </span>
                    </button>
                    <Select pill value={o.status} options={statusOptions(o.status)} styles={STATUS_STYLE} aria-label={`Status for ${o.person}`} onChange={(s) => quick(o, setStatus(o, s, today))} />
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-center text-xs text-slate-500">Showing {shown.length} of {list.length}</p>
            </>
          )}
        </>
      )}

      {list.length > 0 && !photosAvailable() && (
        <p className="mt-3 text-center text-xs text-slate-500">
          Want people&apos;s photos here?{" "}
          <button type="button" className="font-semibold text-brand-600 hover:underline" onClick={() => setPhotoSetup(true)}>Set up photos</button>
        </p>
      )}
      <Modal open={photoSetup} title="Set up photos" onClose={() => setPhotoSetup(false)} wide>
        <SetupTable
          title="Add a place for photos"
          text="Your outreach table needs one new column. Nothing you saved is changed. It takes about a minute."
          sql={PHOTO_SQL}
          onRetry={async () => {
            await reload();
            if (!photosAvailable()) return toast("Not there yet. Run the code in Supabase, wait a few seconds, then check again.", true);
            setPhotoSetup(false);
            toast("Photos are ready");
          }}
        />
      </Modal>

      <Modal open={Boolean(form)} title={form?.id ? "Edit message" : "Add a LinkedIn message"} onClose={() => setForm(null)} wide>
        {form && (
          <OutreachForm
            value={form.value}
            editing={Boolean(form.id)}
            busy={busy}
            onChange={(value) => setForm({ ...form, value })}
            onSave={save}
            onCancel={() => setForm(null)}
          />
        )}
      </Modal>
    </div>
  );
}

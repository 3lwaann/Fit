"use client";

import { usePersistent } from "@/lib/usePersistent";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Award,
  BarChart3,
  ChevronRight,
  ChevronDown,
  Flame,
  MessageSquareReply,
  Plus,
  ScanSearch,
  Send,
  Sparkles,
  Target,
  Upload,
  Users,
  X,
} from "lucide-react";
import { listAnalyses, listJobs, listMasters, listOutreach } from "@/lib/db";
import { addDays } from "@/lib/board";
import { analyzeLink, nextSteps, type NextStep, type StepKind } from "@/lib/nextSteps";
import type { Master } from "@/lib/masters";
import type { Outreach } from "@/lib/outreach";
import { computeInsights, RANGES, type Insights, type Range } from "@/lib/insights";
import type { Job } from "@/lib/tracker";
import { ChartCard, Columns, CountUp, HBars, RateBar, StatTile } from "@/components/Charts";
import { PipelineFlow } from "@/components/PipelineFlow";
import { EmptyState, LoadingBlock, PageHeader, Segmented } from "@/components/ui";
import { CompanyLogo } from "@/components/CompanyLogo";
import { FollowUpNote } from "@/components/FollowUpNote";
import { JOBS_CHANGED, today, useAddJob } from "@/components/JobForm";
import { checkKey } from "@/components/tracker/shared";

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

const per50 = (rate: number) => Math.round((rate / 100) * 50 * 10) / 10;

function Hello() {
  return (
    <>
      {greeting()}
    </>
  );
}

export default function DashboardPage() {
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [range, setRange] = usePersistent<Range>("jobtrak:home-range", "all");
  const [more, setMore] = useState(false);
  const addJob = useAddJob();

  useEffect(() => {
    const load = () => listJobs().then(setJobs).catch((e) => setErr(e.message));
    load();
    window.addEventListener(JOBS_CHANGED, load);
    return () => window.removeEventListener(JOBS_CHANGED, load);
  }, []);

  const s = useMemo(() => (jobs ? computeInsights(jobs, range) : null), [jobs, range]);

  if (err) return <p className="text-sm text-red-600">{err}</p>;
  if (!jobs || !s) return <LoadingBlock />;

  if (jobs.length === 0) {
    return (
      <>
        <PageHeader eyebrow={new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })} title={<Hello />} subtitle="Let's set up your job search." />
        <EmptyState
          icon={Target}
          title="Your dashboard is waiting for data"
          text="Add the jobs you've applied to, or import your spreadsheet. Your stats, odds and forecast show up here."
          action={
            <>
              <button onClick={() => addJob()} className="btn-primary">
                <Plus className="h-3.5 w-3.5" /> Add a job
              </button>
              <Link href="/tracker?import=1" className="btn-secondary">
                <Upload className="h-3.5 w-3.5" /> Import CSV / Excel
              </Link>
            </>
          }
        />
      </>
    );
  }

  const weekDelta = s.thisWeek - s.lastWeek;
  // The streak sits on the date line, so the header stays short.
  const mood =
    s.streakWeeks > 1
      ? `${s.streakWeeks}-week streak`
      : weekDelta > 0
        ? "Ahead of last week"
        : null;

  return (
    <div className="space-y-4 lg:space-y-6">
      <PageHeader
        eyebrow={
          <>
            {new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}
            {mood && <span className="text-brand-600">· {mood}</span>}
          </>
        }
        title={<Hello />}
        actions={
          <>
            <Segmented value={range} options={RANGES} onChange={setRange} />
          </>
        }
      />

      {s.applied === 0 ? (
        <div className="card text-sm text-slate-500">No applications in this period. Try a longer range.</div>
      ) : (
        <>
          {/* One strip, split by hairlines, instead of four separate boxes. */}
          <div className="card grid grid-cols-2 overflow-hidden p-0 sm:p-0 lg:grid-cols-4 [&>*:nth-child(2n)]:border-l [&>*:nth-child(n+3)]:border-t lg:[&>*:nth-child(n+2)]:border-l lg:[&>*:nth-child(n+3)]:border-t-0 [&>*]:border-slate-100">
            <StatTile
              icon={Send}
              tone="brand"
              label="Applications"
              value={<CountUp value={s.applied} />}
              spark={s.weekly.map((w) => w.value)}
              note={
                <>
                  {s.thisWeek} this week
                  {weekDelta !== 0 && (
                    <span className={weekDelta > 0 ? "text-emerald-600" : "text-slate-500"}>
                      {" "}
                      ({weekDelta > 0 ? "+" : ""}
                      {weekDelta})
                    </span>
                  )}
                </>
              }
            />
            <StatTile
              icon={MessageSquareReply}
              tone="sky"
              delay={60}
              label="Response rate"
              value={<CountUp value={s.responseRate} decimals={1} suffix="%" />}
              note={s.perResponse ? s.perResponse <= 1 ? "Most apps get a reply" : `1 reply per ${s.perResponse} apps` : "No replies yet"}
            />
            <StatTile
              icon={Users}
              tone="amber"
              delay={120}
              label="Interview rate"
              value={<CountUp value={s.interviewRate} decimals={1} suffix="%" />}
              note={s.perInterview ? s.perInterview <= 1 ? "Most apps get an interview" : `1 interview per ${s.perInterview} apps` : "No interviews yet"}
            />
            <StatTile
              icon={Award}
              tone="green"
              delay={180}
              label="Offers"
              value={<CountUp value={s.offers} />}
              note={s.perOffer ? s.perOffer <= 1 ? "Most apps get an offer" : `1 offer per ${s.perOffer} apps` : `${s.awaiting} still waiting`}
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-3 lg:gap-6">
            <TailorCard />
            <TodayCard jobs={jobs} />
          </div>

          <button
            onClick={() => setMore((m) => !m)}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-3 text-sm font-semibold text-slate-500 md:hidden"
            aria-expanded={more}
          >
            <BarChart3 className="h-3.5 w-3.5" /> {more ? "Hide stats" : "See pipeline, odds and charts"}
            <ChevronDown className={`h-3.5 w-3.5 transition ${more ? "rotate-180" : ""}`} />
          </button>

          <div className={`space-y-4 lg:space-y-6 ${more ? "" : "hidden md:block"}`}>
          <div className="grid gap-4 xl:grid-cols-3 lg:gap-6">
            <ChartCard
              title="Your pipeline"
              subtitle="Where your applications go."
              className="xl:col-span-2"
            >
              <PipelineFlow s={s} />
            </ChartCard>
            <OddsCard s={s} />
          </div>

          <Breakdown s={s} />
          <RolesCard s={s} />
          </div>

          {s.notApplied > 0 && (
            <p className="text-center text-xs text-slate-500">
              {s.notApplied} saved job{s.notApplied === 1 ? "" : "s"} marked &quot;Not applied yet&quot; {s.notApplied === 1 ? "isn't" : "aren't"} counted.
            </p>
          )}
        </>
      )}
    </div>
  );
}

function OddsCard({ s }: { s: Insights }) {
  return (
    <section className="card relative overflow-hidden">
      <div className="relative">
        <h3>Your odds</h3>
        {s.perInterview ? (
          <div className="mt-3 flex flex-wrap items-baseline gap-x-2">
            <span className="figure animate-reveal text-4xl">
              1 in {s.perInterview}
            </span>
            <span className="text-sm text-slate-500">apps lands an interview</span>
          </div>
        ) : (
          <p className="mt-6 text-sm text-slate-500">No interviews yet. Your odds show after the first one.</p>
        )}

        <div className="mt-6 border-t border-slate-100 pt-6">
          <div className="eyebrow">For every 50 applications</div>
          <div className="mt-3 grid grid-cols-3 gap-4">
            {(
              [
                ["replies", per50(s.responseRate), "text-slate-900"],
                ["interviews", per50(s.interviewRate), "text-slate-900"],
                ["offers", per50(s.offerRate), "text-brand-600"],
              ] as const
            ).map(([label, v, color]) => (
              <div key={label}>
                <div className={`figure text-xl ${color}`}>~{v}</div>
                <div className="text-xs text-slate-500">{label}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="eyebrow mt-6 border-t border-slate-100 pt-6">Next 30 days</div>
        {s.pace > 0 ? (
          <p className="mt-3 max-w-[48ch] text-sm leading-relaxed text-slate-500">
            At <b className="text-slate-900">{s.pace}/week</b>, expect about <b className="text-slate-900">{s.forecast.apps} apps</b> and{" "}
            <b className="text-slate-900">
              {s.forecast.interviews} interview{s.forecast.interviews === 1 ? "" : "s"}
            </b>
            .
            {s.forecast.weeksToInterview && (
              <>
                {" "}
                Next interview likely within{" "}
                <b className="text-slate-900">
                  ~{s.forecast.weeksToInterview} week{s.forecast.weeksToInterview === 1 ? "" : "s"}
                </b>
                .
              </>
            )}
          </p>
        ) : (
          <p className="mt-3 text-sm text-slate-500">No applications in the last 4 weeks. Add some to see a forecast.</p>
        )}
        <p className="mt-4 text-xs text-slate-500">Based on your own history. Not a guarantee.</p>
      </div>
    </section>
  );
}

type Tab = "weekly" | "monthly" | "sources" | "locations";
const TABS: { value: Tab; label: string }[] = [
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
  { value: "sources", label: "Sources" },
  { value: "locations", label: "Locations" },
];

/** Which roles you apply to most, and which ones get answers. Each row opens the tracker filtered to it. */
type Show = "pct" | "num";
const SHOW: { value: Show; label: string }[] = [
  { value: "pct", label: "%" },
  { value: "num", label: "#" },
];

function RolesCard({ s }: { s: Insights }) {
  const [show, setShow] = usePersistent<Show>("jobtrak:roles-show", "pct");
  if (!s.roles.length) return null;
  const pct = show === "pct";
  const count = (apps: number, rate: number) => Math.round((apps * rate) / 100);
  const appShare = (apps: number) => Math.round((apps / Math.max(1, s.applied)) * 100);
  const list = s.roles.slice(0, 7);
  const max = Math.max(1, ...list.map((r) => r.apps));
  // Best role: at least 3 applications and a reply rate above your overall one.
  const best = s.roles
    .filter((r) => r.apps >= 3 && r.responseRate > s.responseRate)
    .sort((a, b) => b.responseRate - a.responseRate || b.apps - a.apps)[0];
  const top = s.roles[0];
  const share = Math.round((top.apps / Math.max(1, s.applied)) * 100);

  return (
    <section className="card">
      <div className="mb-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h3>Roles you apply to</h3>
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span>Show as</span>
            <Segmented value={show} options={SHOW} onChange={setShow} />
          </div>
        </div>
        <p className="mt-1 text-sm text-slate-500">
          {share}% of your applications are {top.label}. Tap a role to see those jobs.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="lg:col-span-3">
          <div className="eyebrow mb-2 grid grid-cols-[1fr_56px_76px] items-end gap-3 sm:grid-cols-[minmax(0,180px)_1fr_60px_80px]">
            <span>Role type</span>
            <span className="hidden sm:block">Applied</span>
            <span className="text-right">Replies</span>
            <span className="whitespace-nowrap text-right">Next step</span>
          </div>
          <ul className="divide-y divide-slate-100">
            {list.map((r, i) => (
              <li key={r.label}>
                <Link
                  href={`/tracker?role=${encodeURIComponent(r.label)}`}
                  className="group -mx-2 grid min-h-[44px] grid-cols-[1fr_56px_76px] items-center gap-3 rounded-lg px-2 py-2 transition hover:bg-slate-50 active:scale-[0.99] sm:grid-cols-[minmax(0,180px)_1fr_60px_80px]"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-slate-900">{r.label}</span>
                    <span className="font-mono text-xs text-slate-500 sm:hidden">{pct ? `${appShare(r.apps)}% of applied` : `${r.apps} applied`}</span>
                  </span>
                  <span className="hidden items-center gap-2 sm:flex">
                    <span className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                      <span
                        className="animate-reveal-x block h-full rounded-full bg-brand-600"
                        style={{ width: `${(r.apps / max) * 100}%`, animationDelay: `${i * 50}ms` }}
                      />
                    </span>
                    <span className="w-9 text-right font-mono text-xs tabular-nums text-slate-900">{pct ? `${appShare(r.apps)}%` : r.apps}</span>
                  </span>
                  <span className={`text-right font-mono text-xs tabular-nums ${r.responseRate > s.responseRate ? "font-semibold text-emerald-700" : "text-slate-500"}`}>
                    {pct ? `${r.responseRate}%` : count(r.apps, r.responseRate)}
                  </span>
                  <span className="flex items-center justify-end gap-1 text-right font-mono text-xs tabular-nums text-slate-500">
                    {pct ? `${r.interviewRate}%` : count(r.apps, r.interviewRate)}
                    <ChevronRight className="h-3.5 w-3.5 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-slate-500" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-slate-500">Green = more replies than your average ({s.responseRate}%).</p>
        </div>

        <div className="lg:col-span-2">
          <div className="eyebrow mb-3">Most applied job titles</div>
          {s.topTitles.length ? <HBars data={s.topTitles} show={show} /> : <Empty />}
          {best && (
            <div className="note mt-6">
              <div className="eyebrow mb-1 !text-brand-600">Tip</div>
              <p>
                <b className="font-semibold text-slate-900">{best.label}</b> gets the most replies: {best.responseRate}% vs your {s.responseRate}% average. Worth applying to more of these.
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function Breakdown({ s }: { s: Insights }) {
  const [tab, setTab] = useState<Tab>("weekly");
  const best = s.sources[0];
  const bestNote = best && s.sources.length > 1 && best.interviewRate > 0 ? best : null;
  const maxInterview = Math.max(...s.sources.map((x) => x.interviewRate), 1);

  return (
    <section className="card">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <h3>Breakdown</h3>
        <div className="-mx-1 overflow-x-auto px-1">
          <Segmented value={tab} options={TABS} onChange={setTab} />
        </div>
      </div>

      <div key={tab} className="min-h-[220px] animate-fade-up">
        {tab === "weekly" && (
          <>
            <Columns data={s.weekly} highlightLast height={165} />
            <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-500">
              <span>
                This week <b className="text-slate-900">{s.thisWeek}</b>
              </span>
              <span>
                Last week <b className="text-slate-900">{s.lastWeek}</b>
              </span>
              <span>
                Average <b className="text-slate-900">{s.pace}/week</b>
              </span>
              {s.streakWeeks > 1 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-2 py-1 font-semibold text-orange-600">
                  <Flame className="h-3.5 w-3.5 animate-float" /> {s.streakWeeks}-week streak
                </span>
              )}
            </div>
          </>
        )}
        {tab === "monthly" &&
          (s.monthly.length ? <Columns data={s.monthly.map((m) => ({ ...m, label: m.label.split(" ")[0] }))} height={170} /> : <Empty />)}
        {tab === "locations" && (s.byLocation.length ? <HBars data={s.byLocation} /> : <Empty />)}
        {tab === "sources" &&
          (s.sources.length === 0 ? (
            <Empty text="Needs 3 or more applications from one source." />
          ) : (
            <>
              {bestNote && (
                <div className="note mb-6">
                  <div className="eyebrow mb-1 !text-brand-600">Tip</div>
                  <p>
                    <b className="font-semibold">{bestNote.label}</b> gets you the most interviews ({bestNote.interviewRate}%). Spend more time there.
                  </p>
                </div>
              )}
              <div className="-mx-1 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-slate-500">
                      <th className="px-1 pb-2 font-semibold">Source</th>
                      <th className="px-1 pb-2 text-right font-semibold">Apps</th>
                      <th className="px-1 pb-2 font-semibold">Reply rate</th>
                      <th className="px-1 pb-2 font-semibold">Interview rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.sources.slice(0, 6).map((src) => (
                      <tr key={src.label} className="border-t border-slate-100">
                        <td className="px-1 py-2 font-semibold text-slate-900">{src.label}</td>
                        <td className="px-1 py-2 text-right tabular-nums text-slate-500">{src.apps}</td>
                        <td className="px-1 py-2">
                          <RateBar value={src.responseRate} />
                        </td>
                        <td className="px-1 py-2">
                          <RateBar value={src.interviewRate} max={maxInterview} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ))}
      </div>
    </section>
  );
}

function Empty({ text = "No data for this period" }: { text?: string }) {
  return <p className="py-16 text-center text-sm text-slate-500">{text}</p>;
}

function TailorCard() {
  const steps = ["Paste the job link", "See how well you fit", "Download a tailored CV"];
  return (
    <section className="card order-2 flex flex-col justify-between gap-4 border-brand-600 bg-brand-600 text-white">
      <div>
        <div className="kicker !text-brand-200 before:!bg-brand-300">Analyze & Tailor</div>
        <h3 className="mt-2 !text-white">Found a job?</h3>
                {/* Numbered steps on hairlines fill the card with what will happen. */}
        <ol className="mt-4 divide-y divide-white/10 border-y border-white/10">
          {steps.map((t, i) => (
            <li key={t} className="flex items-center gap-4 py-1.5 text-sm">
              <span className="font-mono text-xs text-brand-200">0{i + 1}</span>
              <span>{t}</span>
            </li>
          ))}
        </ol>
      </div>
      <Link href="/analyze" className="btn-accent tap w-full">
        <Sparkles className="h-3.5 w-3.5" /> Analyze & Tailor
      </Link>
    </section>
  );
}

const REPLY_TONE: Record<string, string> = {
  "Called for interview": "bg-brand-50 text-brand-600",
  Offer: "bg-emerald-50 text-emerald-700",
  Rejected: "bg-red-50 text-red-700",
  "Not interested": "bg-amber-50 text-amber-700",
  Other: "bg-sky-50 text-sky-700",
};

type Side = "replies" | "next";

/** The latest answers, or what to do today. */
function TodayCard({ jobs }: { jobs: Job[] }) {
  const day = useMemo(() => today(), []);
  const [checks, setChecks] = useState<Map<string, string>>(new Map());
  const [people, setPeople] = useState<Outreach[]>([]);
  const [hidden, setHidden] = usePersistent<Record<string, string>>("jobtrak:not-now", {});
  const [masters, setMasters] = useState<Master[]>([]);
  const [side, setSide] = useState<Side>("replies");
  const [all, setAll] = useState(false);
  const [writing, setWriting] = useState<Job | null>(null);
  useEffect(() => {
    listAnalyses()
      .then((l) => setChecks(new Map([...l].reverse().map((a) => [checkKey(a.company, a.job_title), a.id]))))
      .catch(() => {});
    // No outreach or masters table yet is fine: those steps just don't show.
    listOutreach().then(setPeople).catch(() => {});
    listMasters().then(setMasters).catch(() => {});
  }, []);
  const steps = useMemo(() => nextSteps(jobs, people, day, hidden, masters), [jobs, people, day, hidden, masters]);
  const shown = all ? steps.slice(0, 12) : steps.slice(0, 4);

  return (
    <section className="card order-1 min-w-0 lg:order-3 lg:col-span-2">
      <div className="mb-3 flex items-center justify-between gap-4">
        <Segmented
          value={side}
          options={[
            { value: "replies", label: "Latest replies" },
            { value: "next", label: steps.length ? `Do next (${steps.length})` : "Do next" },
          ]}
          onChange={setSide}
        />
        {side === "replies" ? (
          <Link href="/tracker" className="shrink-0 text-sm font-semibold text-brand-600 hover:underline">
            All jobs
          </Link>
        ) : (
          steps.length > 4 && (
            <button className="shrink-0 text-sm font-semibold text-brand-600 hover:underline" aria-expanded={all} onClick={() => setAll(!all)}>
              {all ? "Show less" : "Show more"}
            </button>
          )
        )}
      </div>
      {side === "replies" ? (
        <LatestReplies jobs={jobs} />
      ) : shown.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-500">Nothing to chase today. Jobs show up here a week after you apply.</p>
      ) : (
        <ul className="divide-y divide-slate-100 border-t border-slate-100">
          {shown.map((s) => (
            <StepRow key={s.id} s={s} check={s.job && checks.get(checkKey(s.job.company, s.job.job_title))} onWrite={setWriting} onHide={() => setHidden((h) => ({ ...h, [s.id]: addDays(day, 7) }))} />
          ))}
        </ul>
      )}
      {writing && <FollowUpNote job={writing} onClose={() => setWriting(null)} />}
    </section>
  );
}

const WHY_TONE: Record<StepKind, string> = {
  due: "text-red-700",
  interview: "text-brand-600",
  outreach: "text-sky-700",
  masters: "text-brand-600",
  quiet: "text-amber-700",
  apply: "text-slate-500",
};

function StepRow({ s, check, onWrite, onHide }: { s: NextStep; check?: string; onWrite: (j: Job) => void; onHide: () => void }) {
  const go = "btn-secondary shrink-0 px-3 py-1.5 text-xs";
  return (
    <li className="flex items-center gap-3 py-1.5">
      <CompanyLogo name={s.job ? s.job.company : s.person?.company || s.title} link={(s.job ?? s.master)?.link} location={s.job?.location ?? s.master?.country} />
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-semibold text-slate-900">{s.title}</div>
        <div className="truncate text-xs text-slate-500">
          <span className={`font-semibold ${WHY_TONE[s.kind]}`}>{s.why}</span> · {s.sub}
        </div>
      </div>
      {s.kind === "outreach" ? (
        <Link className={go} href="/outreach">
          Open
        </Link>
      ) : s.kind === "masters" ? (
        <Link className={go} href={`/masters?open=${s.master!.id}`}>
          Open
        </Link>
      ) : s.kind === "apply" ? (
        <Link className={go} href={check ? `/analyze/${check}` : analyzeLink(s.job!)}>
          Tailor CV
        </Link>
      ) : (
        <button className={go} onClick={() => onWrite(s.job!)}>
          Write
        </button>
      )}
      <button className="btn-ghost -ml-2 -mr-2 shrink-0 px-2" onClick={onHide} aria-label={`Hide ${s.title} for a week`} title="Hide for a week">
        <X className="h-3.5 w-3.5" />
      </button>
    </li>
  );
}

/** Jobs that got an answer, newest first. */
function LatestReplies({ jobs }: { jobs: Job[] }) {
  const list = jobs
    .filter((j) => j.response !== "No response" || j.stage !== "None")
    .sort((a, b) => (b.date_applied ?? b.created_at).localeCompare(a.date_applied ?? a.created_at))
    .slice(0, 4);
  if (!list.length) return <p className="py-6 text-center text-sm text-slate-500">No replies yet. They show up here when you update a job.</p>;
  return (
    <ul className="divide-y divide-slate-100 border-t border-slate-100">
      {list.map((j) => {
        const label = j.response !== "No response" ? j.response : j.stage;
        return (
          <li key={j.id} className="flex items-center gap-3 py-1.5">
            <CompanyLogo name={j.company} link={j.link} location={j.location} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold text-slate-900">{j.company || "Unknown company"}</div>
              <div className="truncate text-xs text-slate-500">{j.job_title}</div>
            </div>
            <span className={`shrink-0 rounded-full px-2 py-1 text-xs font-semibold ${REPLY_TONE[label] ?? "bg-amber-50 text-amber-700"}`}>
              {label === "Called for interview" ? "Interview" : label}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

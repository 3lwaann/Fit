"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Award,
  BarChart3,
  BellRing,
  CalendarClock,
  Flame,
  Lightbulb,
  MessageSquareReply,
  Plus,
  Send,
  Sparkles,
  Target,
  TrendingUp,
  Upload,
  Users,
} from "lucide-react";
import { listJobs } from "@/lib/db";
import { computeInsights, RANGES, type Insights, type Range } from "@/lib/insights";
import type { Job } from "@/lib/tracker";
import { ChartCard, Columns, CountUp, HBars, RateBar, StatTile } from "@/components/Charts";
import { PipelineFlow } from "@/components/PipelineFlow";
import { EmptyState, LoadingBlock, PageHeader, Segmented } from "@/components/ui";
import { CompanyLogo } from "@/components/CompanyLogo";
import { JOBS_CHANGED, useAddJob } from "@/components/JobForm";

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

const per50 = (rate: number) => Math.round((rate / 100) * 50 * 10) / 10;

function Hello() {
  return (
    <>
      {greeting()} <span className="inline-block origin-[70%_70%] animate-wave">👋</span>
    </>
  );
}

export default function DashboardPage() {
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [range, setRange] = useState<Range>("all");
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
        <PageHeader title={<Hello />} subtitle="Let's set up your job search." />
        <EmptyState
          icon={Target}
          title="Your dashboard is waiting for data"
          text="Add the jobs you've applied to, or import your spreadsheet. Your stats, odds and forecast show up here."
          action={
            <>
              <button onClick={() => addJob()} className="btn-primary">
                <Plus className="h-4 w-4" /> Add a job
              </button>
              <Link href="/tracker?import=1" className="btn-secondary">
                <Upload className="h-4 w-4" /> Import CSV / Excel
              </Link>
            </>
          }
        />
      </>
    );
  }

  const weekDelta = s.thisWeek - s.lastWeek;
  const mood =
    s.streakWeeks > 1
      ? `You're on a ${s.streakWeeks}-week streak. Keep it going.`
      : weekDelta > 0
        ? "You're ahead of last week. Nice work."
        : "Here's how your job search is going.";

  return (
    <div className="space-y-4">
      <PageHeader
        title={<Hello />}
        subtitle={mood}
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
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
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
                    <span className={weekDelta > 0 ? "text-emerald-600" : "text-slate-400"}>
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
              note={s.perResponse ? `1 reply per ${s.perResponse} apps` : "No replies yet"}
            />
            <StatTile
              icon={Users}
              tone="amber"
              delay={120}
              label="Interview rate"
              value={<CountUp value={s.interviewRate} decimals={1} suffix="%" />}
              note={s.perInterview ? `1 interview per ${s.perInterview} apps` : "No interviews yet"}
            />
            <StatTile
              icon={Award}
              tone="green"
              delay={180}
              label="Offers"
              value={<CountUp value={s.offers} />}
              note={s.perOffer ? `1 offer per ${s.perOffer} apps` : `${s.awaiting} still waiting`}
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <ChartCard
              title={
                <>
                  <Sparkles className="h-4 w-4 text-violet-500" /> Your pipeline
                </>
              }
              subtitle="Where your applications go. The % on each line is the step-to-step rate."
              className="lg:col-span-2"
            >
              <PipelineFlow s={s} />
            </ChartCard>
            <OddsCard s={s} />
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Breakdown s={s} />
            <FollowUps s={s} />
          </div>

          {s.notApplied > 0 && (
            <p className="text-center text-xs text-slate-400">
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
      <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-gradient-to-br from-violet-200/50 to-sky-100/40 blur-2xl" />
      <div className="relative">
        <div className="flex items-center gap-2 text-sm font-semibold text-violet-700">
          <Target className="h-4 w-4" /> Your odds
        </div>
        {s.perInterview ? (
          <div className="mt-2 flex flex-wrap items-baseline gap-x-2">
            <span className="bg-gradient-to-r from-indigo-600 to-violet-600 bg-clip-text text-4xl font-extrabold tracking-tight text-transparent">
              1 in {s.perInterview}
            </span>
            <span className="text-sm text-slate-600">apps lands an interview</span>
          </div>
        ) : (
          <p className="mt-2 text-sm text-slate-600">No interviews yet. Your odds show after the first one.</p>
        )}

        <div className="mt-4 rounded-xl bg-slate-50/80 p-3 ring-1 ring-slate-100">
          <div className="eyebrow">For every 50 applications</div>
          <div className="mt-2 grid grid-cols-3 gap-2 text-center">
            {(
              [
                ["replies", per50(s.responseRate), "text-sky-600"],
                ["interviews", per50(s.interviewRate), "text-amber-600"],
                ["offers", per50(s.offerRate), "text-emerald-600"],
              ] as const
            ).map(([label, v, color]) => (
              <div key={label}>
                <div className={`text-xl font-bold tabular-nums ${color}`}>~{v}</div>
                <div className="text-xs text-slate-500">{label}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-4 flex items-center gap-2 text-sm font-semibold text-slate-900">
          <TrendingUp className="h-4 w-4 text-indigo-500" /> Next 30 days
        </div>
        {s.pace > 0 ? (
          <p className="mt-1 text-sm leading-relaxed text-slate-600">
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
          <p className="mt-1 text-sm text-slate-600">No applications in the last 4 weeks. Add some to see a forecast.</p>
        )}
        <p className="mt-3 text-[11px] text-slate-400">Based on your own history. Not a guarantee.</p>
      </div>
    </section>
  );
}

type Tab = "weekly" | "monthly" | "sources" | "roles" | "locations";
const TABS: { value: Tab; label: string }[] = [
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
  { value: "sources", label: "Sources" },
  { value: "roles", label: "Roles" },
  { value: "locations", label: "Locations" },
];

function Breakdown({ s }: { s: Insights }) {
  const [tab, setTab] = useState<Tab>("weekly");
  const best = s.sources[0];
  const bestNote = best && s.sources.length > 1 && best.interviewRate > 0 ? best : null;
  const maxInterview = Math.max(...s.sources.map((x) => x.interviewRate), 1);

  return (
    <section className="card lg:col-span-2">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 font-semibold text-slate-900">
          <BarChart3 className="h-4 w-4 text-indigo-500" /> Breakdown
        </h3>
        <div className="-mx-1 flex gap-1 overflow-x-auto px-1" role="tablist">
          {TABS.map((t) => (
            <button
              key={t.value}
              role="tab"
              aria-selected={tab === t.value}
              onClick={() => setTab(t.value)}
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition ${
                tab === t.value ? "bg-indigo-600 text-white shadow-sm" : "text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              }`}
            >
              {t.label}
            </button>
          ))}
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
                <span className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-2 py-0.5 font-semibold text-orange-600">
                  <Flame className="h-3.5 w-3.5 animate-float" /> {s.streakWeeks}-week streak
                </span>
              )}
            </div>
          </>
        )}
        {tab === "monthly" &&
          (s.monthly.length ? <Columns data={s.monthly.map((m) => ({ ...m, label: m.label.split(" ")[0] }))} height={170} /> : <Empty />)}
        {tab === "roles" && (s.byRole.length ? <HBars data={s.byRole} /> : <Empty />)}
        {tab === "locations" && (s.byLocation.length ? <HBars data={s.byLocation} /> : <Empty />)}
        {tab === "sources" &&
          (s.sources.length === 0 ? (
            <Empty text="Needs 3 or more applications from one source." />
          ) : (
            <>
              {bestNote && (
                <p className="mb-3 flex items-start gap-2 rounded-xl bg-amber-50/70 px-3 py-2 text-sm text-slate-700">
                  <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                  <span>
                    <b>{bestNote.label}</b> gets you the most interviews ({bestNote.interviewRate}%). Spend more time there.
                  </span>
                </p>
              )}
              <div className="-mx-1 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-slate-500">
                      <th className="px-1 pb-2 font-medium">Source</th>
                      <th className="px-1 pb-2 text-right font-medium">Apps</th>
                      <th className="px-1 pb-2 font-medium">Reply rate</th>
                      <th className="px-1 pb-2 font-medium">Interview rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.sources.slice(0, 6).map((src) => (
                      <tr key={src.label} className="border-t border-slate-100">
                        <td className="px-1 py-2 font-medium text-slate-800">{src.label}</td>
                        <td className="px-1 py-2 text-right tabular-nums text-slate-600">{src.apps}</td>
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
  return <p className="py-16 text-center text-sm text-slate-400">{text}</p>;
}

function FollowUps({ s }: { s: Insights<Job> }) {
  const list = s.followUps.slice(0, 5);
  return (
    <section className="card">
      <div className="mb-3 flex items-start justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 font-semibold text-slate-900">
            <BellRing className="h-4 w-4 text-rose-500" /> Follow up
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">Applied 1 to 4 weeks ago, no reply yet</p>
        </div>
        {s.followUps.length > 0 && <span className="rounded-full bg-rose-50 px-2 py-0.5 text-xs font-bold text-rose-600">{s.followUps.length}</span>}
      </div>
      {list.length === 0 ? (
        <p className="py-10 text-center text-sm text-slate-400">You&apos;re all caught up. 🎉</p>
      ) : (
        <ul className="-mx-2">
          {list.map(({ job, days }, i) => (
            <li
              key={job.id}
              className="flex animate-fade-up items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-slate-50"
              style={{ animationDelay: `${i * 50}ms` }}
            >
              <CompanyLogo name={job.company} link={job.link} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold text-slate-900">{job.company || "Unknown company"}</div>
                <div className="truncate text-xs text-slate-500">{job.job_title}</div>
              </div>
              <span className="flex shrink-0 items-center gap-1 text-xs text-slate-500">
                <CalendarClock className="h-3.5 w-3.5" /> {days}d
              </span>
            </li>
          ))}
        </ul>
      )}
      {s.ghosted > 0 && <p className="mt-2 border-t border-slate-100 pt-2 text-xs text-slate-500">{s.ghosted} more had no reply for over a month.</p>}
    </section>
  );
}

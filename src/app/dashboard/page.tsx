"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Award,
  BellRing,
  CalendarClock,
  Flame,
  Lightbulb,
  MessageSquareReply,
  Plus,
  Send,
  Target,
  TrendingUp,
  Upload,
  Users,
} from "lucide-react";
import { listJobs } from "@/lib/db";
import { computeInsights, RANGES, type Range } from "@/lib/insights";
import type { Job } from "@/lib/tracker";
import { ChartCard, Columns, Funnel, HBars, RateBar, StatTile } from "@/components/Charts";
import { EmptyState, Initial, LoadingBlock, PageHeader, Segmented } from "@/components/ui";

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

const per50 = (rate: number) => Math.round((rate / 100) * 50 * 10) / 10;

export default function DashboardPage() {
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [range, setRange] = useState<Range>("all");

  useEffect(() => {
    listJobs().then(setJobs).catch((e) => setErr(e.message));
  }, []);

  const s = useMemo(() => (jobs ? computeInsights(jobs, range) : null), [jobs, range]);

  if (err) return <p className="text-sm text-red-600">{err}</p>;
  if (!jobs || !s) return <LoadingBlock />;

  if (jobs.length === 0) {
    return (
      <>
        <PageHeader title={`${greeting()} 👋`} subtitle="Let's set up your job search." />
        <EmptyState
          icon={Target}
          title="Your dashboard is waiting for data"
          text="Add the jobs you've applied to, or import your existing spreadsheet. Your stats, odds and forecast appear here."
          action={
            <>
              <Link href="/tracker?new=1" className="btn-primary">
                <Plus className="h-4 w-4" /> Add a job
              </Link>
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
  const best = s.sources[0];
  const bestNote = best && s.sources.length > 1 && best.interviewRate > 0 ? best : null;

  return (
    <div className="space-y-5">
      <PageHeader
        title={`${greeting()} 👋`}
        subtitle="Here's how your job search is going."
        actions={
          <>
            <Segmented value={range} options={RANGES} onChange={setRange} />
            <Link href="/tracker?new=1" className="btn-primary">
              <Plus className="h-4 w-4" /> Add job
            </Link>
          </>
        }
      />

      {s.applied === 0 ? (
        <div className="card text-sm text-slate-500">No applications in this period. Try a longer range.</div>
      ) : (
        <>
          {/* Headline numbers */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatTile
              icon={Send}
              tone="brand"
              label="Applications"
              value={s.applied}
              note={
                <>
                  {s.thisWeek} this week
                  {weekDelta !== 0 && (
                    <span className={weekDelta > 0 ? "text-emerald-600" : "text-slate-400"}>
                      {" "}
                      ({weekDelta > 0 ? "+" : ""}
                      {weekDelta} vs last)
                    </span>
                  )}
                </>
              }
            />
            <StatTile
              icon={MessageSquareReply}
              label="Response rate"
              value={`${s.responseRate}%`}
              note={s.perResponse ? `1 reply per ${s.perResponse} applications` : "No replies yet"}
            />
            <StatTile
              icon={Users}
              tone="amber"
              label="Interview rate"
              value={`${s.interviewRate}%`}
              note={s.perInterview ? `1 interview per ${s.perInterview} applications` : "No interviews yet"}
            />
            <StatTile
              icon={Award}
              tone="green"
              label="Offers"
              value={s.offers}
              note={s.perOffer ? `1 offer per ${s.perOffer} applications` : `${s.rejected} rejected · ${s.awaiting} waiting`}
            />
          </div>

          {/* Funnel + odds */}
          <div className="grid gap-5 lg:grid-cols-3">
            <ChartCard title="Your funnel" subtitle="How far your applications get" className="lg:col-span-2">
              <Funnel steps={s.funnel} />
              <div className="mt-5 grid grid-cols-3 gap-3 border-t border-slate-100 pt-4 text-center">
                <div>
                  <div className="text-lg font-bold tabular-nums text-slate-900">{s.awaiting}</div>
                  <div className="text-xs text-slate-500">Waiting to hear back</div>
                </div>
                <div>
                  <div className="text-lg font-bold tabular-nums text-slate-900">{s.rejected}</div>
                  <div className="text-xs text-slate-500">Rejected ({s.rejectionRate}%)</div>
                </div>
                <div>
                  <div className="text-lg font-bold tabular-nums text-slate-900">{s.assessments}</div>
                  <div className="text-xs text-slate-500">Assessments</div>
                </div>
              </div>
            </ChartCard>

            <section className="card relative overflow-hidden bg-gradient-to-br from-brand-50 via-white to-white">
              <div className="flex items-center gap-2 text-sm font-semibold text-brand-700">
                <Target className="h-4 w-4" /> Your odds
              </div>
              {s.perInterview ? (
                <>
                  <div className="mt-3 text-4xl font-extrabold tracking-tight text-slate-900">1 in {s.perInterview}</div>
                  <p className="text-sm text-slate-600">applications turns into an interview.</p>
                </>
              ) : (
                <p className="mt-3 text-sm text-slate-600">No interviews yet. Keep going: your odds appear after your first one.</p>
              )}
              <div className="mt-5 rounded-xl bg-white/80 p-3.5 ring-1 ring-slate-100">
                <div className="eyebrow">For every 50 applications</div>
                <div className="mt-2 grid grid-cols-3 gap-2 text-center">
                  {[
                    ["replies", per50(s.responseRate)],
                    ["interviews", per50(s.interviewRate)],
                    ["offers", per50(s.offerRate)],
                  ].map(([label, v]) => (
                    <div key={label as string}>
                      <div className="text-xl font-bold tabular-nums text-slate-900">~{v}</div>
                      <div className="text-xs text-slate-500">{label}</div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="mt-5">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <TrendingUp className="h-4 w-4 text-brand-600" /> Next 30 days
                </div>
                {s.pace > 0 ? (
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                    At your pace of <b className="text-slate-900">{s.pace} a week</b>, expect about{" "}
                    <b className="text-slate-900">{s.forecast.apps} applications</b> and{" "}
                    <b className="text-slate-900">
                      {s.forecast.interviews} interview{s.forecast.interviews === 1 ? "" : "s"}
                    </b>
                    .
                    {s.forecast.weeksToInterview && (
                      <> Your next interview is likely within <b className="text-slate-900">~{s.forecast.weeksToInterview} week{s.forecast.weeksToInterview === 1 ? "" : "s"}</b>.</>
                    )}
                  </p>
                ) : (
                  <p className="mt-1.5 text-sm text-slate-600">No applications in the last 4 weeks. Add some to see a forecast.</p>
                )}
              </div>
              <p className="mt-4 text-[11px] leading-snug text-slate-400">Estimates from your own history. Not a guarantee.</p>
            </section>
          </div>

          {/* Activity + follow-ups */}
          <div className="grid gap-5 lg:grid-cols-3">
            <ChartCard
              title="Weekly activity"
              subtitle="Applications per week, last 12 weeks"
              className="lg:col-span-2"
              action={
                s.streakWeeks > 1 ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700">
                    <Flame className="h-3.5 w-3.5" /> {s.streakWeeks}-week streak
                  </span>
                ) : undefined
              }
            >
              <Columns data={s.weekly} highlightLast />
              <div className="mt-5 grid grid-cols-3 divide-x divide-slate-100 rounded-xl bg-slate-50 py-3 text-center">
                {[
                  [s.thisWeek, "This week"],
                  [s.lastWeek, "Last week"],
                  [s.pace, "Weekly average"],
                ].map(([v, l]) => (
                  <div key={l}>
                    <div className="text-lg font-bold tabular-nums text-slate-900">{v}</div>
                    <div className="text-xs text-slate-500">{l}</div>
                  </div>
                ))}
              </div>
            </ChartCard>

            <section className="card">
              <div className="mb-4 flex items-start justify-between gap-2">
                <div>
                  <h3 className="flex items-center gap-2 font-semibold text-slate-900">
                    <BellRing className="h-4 w-4 text-brand-600" /> Follow up
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">Applied 1 to 4 weeks ago, no reply yet</p>
                </div>
                {s.followUps.length > 0 && (
                  <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-bold text-brand-700">{s.followUps.length}</span>
                )}
              </div>
              {s.followUps.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-400">You&apos;re all caught up.</p>
              ) : (
                <ul className="-mx-2 space-y-0.5">
                  {s.followUps.slice(0, 5).map(({ job, days }) => (
                    <li key={job.id} className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-slate-50">
                      <Initial name={job.company} />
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
              {s.ghosted > 0 && (
                <p className="mt-3 border-t border-slate-100 pt-3 text-xs text-slate-500">
                  {s.ghosted} application{s.ghosted === 1 ? " has" : "s have"} had no reply for over a month.
                </p>
              )}
            </section>
          </div>

          {/* Best sources */}
          <div className="grid gap-5 lg:grid-cols-3">
            <ChartCard
              title="What works best"
              subtitle="Sources with 3 or more applications, best first"
              className="lg:col-span-2"
              empty={s.sources.length === 0}
            >
              {bestNote && (
                <p className="mb-4 flex items-start gap-2 rounded-xl bg-brand-50/70 px-3.5 py-2.5 text-sm text-slate-700">
                  <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
                  <span>
                    <b>{bestNote.label}</b> gets you the most interviews and assessments ({bestNote.interviewRate}%). Consider
                    putting more of your time there.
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
                        <td className="px-1 py-2.5 font-medium text-slate-800">{src.label}</td>
                        <td className="px-1 py-2.5 text-right tabular-nums text-slate-600">{src.apps}</td>
                        <td className="px-1 py-2.5"><RateBar value={src.responseRate} /></td>
                        <td className="px-1 py-2.5"><RateBar value={src.interviewRate} max={Math.max(...s.sources.map((x) => x.interviewRate))} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </ChartCard>
            <ChartCard title="Role types" subtitle="What you're applying for" empty={s.byRole.length === 0}>
              <HBars data={s.byRole} />
            </ChartCard>
          </div>

          {/* Breakdowns */}
          <div className="grid gap-5 lg:grid-cols-3">
            <ChartCard title="Applications per month" className="lg:col-span-2" empty={s.monthly.length === 0}>
              <Columns data={s.monthly.map((m) => ({ ...m, label: m.label.split(" ")[0] }))} />
            </ChartCard>
            <ChartCard title="Locations" empty={s.byLocation.length === 0}>
              <HBars data={s.byLocation} />
            </ChartCard>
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

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { listJobs } from "@/lib/db";
import { computeMetrics, type Job } from "@/lib/tracker";
import { ColumnChart, HBarChart, StatTile } from "@/components/Charts";

export default function DashboardPage() {
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    listJobs().then(setJobs).catch((e) => setErr(e.message));
  }, []);

  if (err) return <p className="text-sm text-red-600">{err}</p>;
  if (!jobs) return <p className="text-sm text-slate-500">Loading…</p>;

  const m = computeMetrics(jobs);

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-bold text-slate-900">Dashboard</h1>
        <p className="text-sm text-slate-500">Your job search at a glance, from the jobs in your tracker.</p>
      </header>

      {jobs.length === 0 ? (
        <div className="card text-sm text-slate-600">
          No jobs yet. <Link href="/tracker" className="underline">Add jobs or import a CSV/Excel file</Link> in the tracker.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
            <StatTile label="Total applications" value={m.total} />
            <StatTile label="Awaiting response" value={m.awaiting} />
            <StatTile label="Interviews" value={m.interviews} note={`${m.interviewRate}% interview rate`} />
            <StatTile label="Assessments" value={m.assessments} note={`${m.assessmentRate}% assessment rate`} />
            <StatTile label="Offers" value={m.offers} />
            <StatTile label="Rejected" value={m.rejected} note={`${m.rejectionRate}% rejection rate`} />
          </div>
          <p className="text-sm text-slate-600">
            <b className="tabular-nums">{m.progressRate}%</b> of your applications reached an interview or assessment.
          </p>

          <ColumnChart title="Applications per month" data={m.monthly} />
          <div className="grid gap-4 md:grid-cols-2">
            <HBarChart title="By location" data={m.byLocation} />
            <HBarChart title="By source" data={m.bySource} />
            <HBarChart title="By role type" data={m.byRole} />
            <HBarChart title="By stage" data={m.byStage} />
          </div>
        </>
      )}
    </div>
  );
}

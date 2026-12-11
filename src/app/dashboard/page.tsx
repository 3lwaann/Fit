"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { listAnalyses } from "@/lib/store";
import type { SavedAnalysis } from "@/lib/types";

function scoreColor(n: number) {
  if (n >= 75) return "text-green-700";
  if (n >= 50) return "text-amber-700";
  return "text-red-700";
}

export default function DashboardPage() {
  const [rows, setRows] = useState<SavedAnalysis[]>([]);
  useEffect(() => setRows(listAnalyses()), []);
  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Dashboard</h1>
          <p className="text-sm text-slate-500">Your saved analyses. Reuses your single saved resume + persona.</p>
        </div>
        <Link href="/analyze" className="btn-primary">
          + New analysis
        </Link>
      </header>

      {rows.length === 0 ? (
        <div className="card text-sm text-slate-500">
          No analyses yet. <Link href="/analyze" className="underline">Analyze a job</Link> to get started.
        </div>
      ) : (
        <div className="card overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs uppercase text-slate-500">
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Company</th>
                <th className="px-4 py-3">Fit</th>
                <th className="px-4 py-3">Must-have</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Date</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className={`border-b border-slate-100 hover:bg-slate-50 ${r.status === "dismissed" ? "opacity-50" : ""}`}>
                  <td className="px-4 py-3">
                    <Link href={`/analyze/${r.id}`} className="font-medium text-slate-900 hover:underline">
                      {r.jobTitle || "Untitled role"}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{r.company || "—"}</td>
                  <td className={`px-4 py-3 font-semibold ${scoreColor(r.report.score.fit)}`}>{r.report.score.fit}</td>
                  <td className={`px-4 py-3 font-semibold ${scoreColor(r.report.score.mustHaveCoverage)}`}>{r.report.score.mustHaveCoverage}%</td>
                  <td className="px-4 py-3 text-slate-500">{r.status}</td>
                  <td className="px-4 py-3 text-slate-400">{new Date(r.createdAt).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

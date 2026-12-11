"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ReportView } from "@/components/ReportView";
import { getAnalysis } from "@/lib/db";
import type { SavedAnalysis } from "@/lib/types";

export default function AnalysisDetailPage({ params }: { params: { id: string } }) {
  const [analysis, setAnalysis] = useState<SavedAnalysis | null | undefined>(undefined);
  useEffect(() => {
    getAnalysis(params.id).then(setAnalysis).catch(() => setAnalysis(null));
  }, [params.id]);

  return (
    <div className="space-y-4">
      <Link href="/analyze" className="text-sm text-slate-500 hover:underline">
        ← Back to Analyze
      </Link>
      {analysis === undefined && <p className="text-sm text-slate-500">Loading…</p>}
      {analysis === null && <div className="card text-sm text-slate-500">Analysis not found.</div>}
      {analysis && <ReportView analysis={analysis} />}
    </div>
  );
}

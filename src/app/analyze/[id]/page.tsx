"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ReportView } from "@/components/ReportView";
import { getAnalysis } from "@/lib/store";
import type { SavedAnalysis } from "@/lib/types";

export default function AnalysisDetailPage({ params }: { params: { id: string } }) {
  const [analysis, setAnalysis] = useState<SavedAnalysis | null | undefined>(undefined);
  useEffect(() => setAnalysis(getAnalysis(params.id)), [params.id]);

  return (
    <div className="space-y-4">
      <Link href="/dashboard" className="text-sm text-slate-500 hover:underline">
        ← Back to dashboard
      </Link>
      {analysis === null && <div className="card text-sm text-slate-500">Analysis not found in this browser.</div>}
      {analysis && <ReportView analysis={analysis} />}
    </div>
  );
}

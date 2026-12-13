"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { LoadingBlock } from "@/components/ui";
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
      <Link href="/analyze" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-slate-900">
        <ArrowLeft className="h-3.5 w-3.5" /> Back
      </Link>
      {analysis === undefined && <LoadingBlock />}
      {analysis === null && <div className="card text-sm text-slate-500">Analysis not found.</div>}
      {analysis && <ReportView analysis={analysis} />}
    </div>
  );
}

import { notFound } from "next/navigation";
import Link from "next/link";
import { getAnalysis, parseReport, getCompanyResearch } from "@/lib/queries";
import { ReportView } from "@/components/ReportView";

export const dynamic = "force-dynamic";

export default function AnalysisDetailPage({ params }: { params: { id: string } }) {
  const row = getAnalysis(Number(params.id));
  if (!row) notFound();
  const report = parseReport(row);
  const research = getCompanyResearch(row.id);
  if (research) research.company = row.company;

  return (
    <div className="space-y-4">
      <Link href="/dashboard" className="text-sm text-slate-500 hover:underline">
        ← Back to dashboard
      </Link>
      <ReportView
        analysisId={row.id}
        report={report}
        jobTitle={row.job_title}
        company={row.company}
        initialStatus={row.status}
        initialRewrite={row.rewrite_text}
        initialCoverLetter={row.cover_letter_text}
        initialResearch={research}
      />
    </div>
  );
}

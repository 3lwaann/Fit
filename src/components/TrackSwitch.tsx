import Link from "next/link";

/** Phones only: jobs and masters share one tab at the bottom, so this switches between them. */
export function TrackSwitch({ on }: { on: "jobs" | "masters" }) {
  const item = (href: string, label: string, active: boolean) => (
    <Link href={href} aria-current={active ? "page" : undefined} className={`flex-1 rounded-full px-3 py-1.5 text-center text-sm font-semibold transition ${active ? "bg-brand-600 text-white shadow-sm" : "text-slate-500"}`}>
      {label}
    </Link>
  );
  return (
    <nav className="mb-4 flex rounded-full bg-slate-900/[0.06] p-1 md:hidden" aria-label="Jobs or masters">
      {item("/tracker", "Jobs", on === "jobs")}
      {item("/masters", "Masters", on === "masters")}
    </nav>
  );
}

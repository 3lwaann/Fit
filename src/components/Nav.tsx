"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/profile", label: "Profile (CV)" },
  { href: "/persona", label: "Persona" },
  { href: "/analyze", label: "Analyze" },
  { href: "/discover", label: "Find jobs" },
  { href: "/dashboard", label: "Dashboard" },
];

export function Nav() {
  const pathname = usePathname();
  return (
    <nav className="w-56 shrink-0 border-r border-slate-200 bg-white px-3 py-6">
      <div className="px-2 mb-6">
        <div className="text-lg font-bold text-slate-900">FitCheck</div>
        <div className="text-xs text-slate-500">Honest fit analysis</div>
      </div>
      <ul className="space-y-1">
        {LINKS.map((l) => {
          const active = pathname === l.href || pathname.startsWith(l.href + "/");
          return (
            <li key={l.href}>
              <Link
                href={l.href}
                className={`block rounded-md px-3 py-2 text-sm font-medium ${
                  active ? "bg-slate-900 text-white" : "text-slate-700 hover:bg-slate-100"
                }`}
              >
                {l.label}
              </Link>
            </li>
          );
        })}
      </ul>
      <div className="mt-8 px-2 text-[11px] leading-snug text-slate-400">
        Your CV, persona and analyses are saved in this browser only. They are sent to the
        server only when you run an analysis, rewrite, cover letter or research.
      </div>
    </nav>
  );
}

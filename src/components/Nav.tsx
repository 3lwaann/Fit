"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { supabase } from "@/lib/supabase";

const LINKS = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/tracker", label: "Tracker" },
  { href: "/analyze", label: "Analyze" },
  { href: "/profile", label: "Resume" },
];

export function Nav({ email }: { email: string }) {
  const pathname = usePathname();
  return (
    <nav className="shrink-0 border-b border-slate-200 bg-white px-3 py-3 md:w-52 md:border-b-0 md:border-r md:py-6">
      <div className="mb-2 px-2 md:mb-6">
        <div className="text-lg font-bold text-slate-900">FitCheck</div>
      </div>
      <ul className="flex gap-1 overflow-x-auto md:flex-col">
        {LINKS.map((l) => {
          const active = pathname === l.href || pathname.startsWith(l.href + "/");
          return (
            <li key={l.href}>
              <Link
                href={l.href}
                className={`block whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium ${
                  active ? "bg-slate-900 text-white" : "text-slate-700 hover:bg-slate-100"
                }`}
              >
                {l.label}
              </Link>
            </li>
          );
        })}
      </ul>
      <div className="mt-3 flex items-center justify-between gap-2 px-2 text-xs text-slate-500 md:mt-8 md:block">
        <div className="truncate" title={email}>{email}</div>
        <button className="underline md:mt-1" onClick={() => supabase.auth.signOut()}>
          Sign out
        </button>
      </div>
    </nav>
  );
}

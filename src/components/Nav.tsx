"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { FileText, LayoutDashboard, ListChecks, LogOut, Plus, ScanSearch, ShieldCheck, UserRound } from "lucide-react";
import { useAddJob } from "./JobForm";
import { isAdmin } from "@/lib/db";
import { supabase } from "@/lib/supabase";
import { Logo, Modal } from "./ui";
import { NameForm } from "./ProfileName";
import { useProfileName } from "@/lib/profile";

const LINKS: { href: string; label: string; short?: string; icon: typeof ScanSearch }[] = [
  { href: "/dashboard", label: "Dashboard", short: "", icon: LayoutDashboard },
  { href: "/tracker", label: "Tracker", icon: ListChecks },
  { href: "/analyze", label: "Analyze & Tailor", short: "Tailor", icon: ScanSearch },
  { href: "/profile", label: "Profile", icon: FileText },
];

export function Nav({ email }: { email: string }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const [admin, setAdmin] = useState(false);
  const addJob = useAddJob();
  const { name } = useProfileName();
  const [profile, setProfile] = useState(false);
  const initials = (name.trim() ? name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("") : email[0]) ?? "?";

  useEffect(() => {
    isAdmin().then(setAdmin);
  }, []);

  useEffect(() => {
    const close = (e: MouseEvent) => menu.current && !menu.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const links = (mobile: boolean) =>
    LINKS.map((l) => {
      const active = pathname === l.href || pathname.startsWith(l.href + "/");
      return (
        <Link
          key={l.href}
          href={l.href}
          className={`flex items-center gap-2 whitespace-nowrap rounded-xl px-3 py-2 text-sm font-semibold transition ${
            active ? "bg-brand-50 text-brand-700 ring-1 ring-brand-100" : "text-slate-500 hover:bg-slate-100/70 hover:text-slate-900"
          } ${mobile ? "flex-1 flex-col gap-1 px-1 py-1.5 text-[11px]" : ""}`}
        >
          <l.icon className={mobile ? "h-5 w-5" : "h-4 w-4"} />
          {(mobile && l.short) || l.label}
        </Link>
      );
    });

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-slate-100 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 md:gap-5 sm:px-6 lg:px-8">
          <Link href="/dashboard" aria-label="JobFit home">
            <Logo />
          </Link>
          <nav className="hidden flex-1 items-center gap-1 md:flex">{links(false)}</nav>
          <button onClick={() => addJob()} className="btn-primary ml-auto px-3 py-2 sm:px-4" aria-label="Add job">
            <Plus className="h-4 w-4" /> <span className="hidden sm:inline">Add job</span>
          </button>
          <div className="relative" ref={menu}>
            <button
              onClick={() => setOpen((o) => !o)}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-600 text-sm font-bold uppercase text-white ring-4 ring-brand-50 transition hover:bg-brand-700"
              aria-label="Account menu"
              aria-expanded={open}
            >
              {initials}
            </button>
            {open && (
              <div className="absolute right-0 mt-2 w-64 animate-fade-up rounded-2xl border border-slate-100 bg-white p-2 shadow-lift">
                <div className="px-3 py-2">
                  <div className="truncate text-sm font-semibold text-slate-900">{name || "Add your name"}</div>
                  <div className="truncate text-xs text-slate-500">{email}</div>
                </div>
                <button
                  onClick={() => {
                    setOpen(false);
                    setProfile(true);
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  <UserRound className="h-4 w-4" /> Your profile
                </button>
                {admin && (
                  <Link
                    href="/admin"
                    onClick={() => setOpen(false)}
                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <ShieldCheck className="h-4 w-4" /> Admin
                  </Link>
                )}
                <button
                  onClick={() => supabase.auth.signOut()}
                  className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  <LogOut className="h-4 w-4" /> Sign out
                </button>
              </div>
            )}
          </div>
        </div>
      </header>
      <Modal open={profile} title="Your profile" onClose={() => setProfile(false)}>
        <NameForm autoFocus onSaved={() => setProfile(false)} />
        <p className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-400">Signed in as {email}</p>
      </Modal>
      {/* Phone: tab bar at the bottom */}
      <nav className="fixed inset-x-0 bottom-0 z-40 flex gap-1 border-t border-slate-100 bg-white/95 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1.5 backdrop-blur md:hidden">
        {links(true)}
      </nav>
    </>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { FileText, GraduationCap, Home, ListChecks, LogOut, MessageSquare, Plus, ScanSearch, Settings, ShieldCheck } from "lucide-react";
import { useAddJob } from "./JobForm";
import { isAdmin } from "@/lib/db";
import { supabase } from "@/lib/supabase";
import { Logo } from "./ui";
import { useProfileName } from "@/lib/profile";

const LINKS: { href: string; label: string; short?: string; icon: typeof ScanSearch }[] = [
  { href: "/dashboard", label: "Home", icon: Home },
  { href: "/tracker", label: "Tracker", icon: ListChecks },
  { href: "/analyze", label: "Analyze & Tailor", short: "Tailor", icon: ScanSearch },
  { href: "/outreach", label: "Outreach", icon: MessageSquare },
  { href: "/masters", label: "Masters", icon: GraduationCap },
  { href: "/profile", label: "Profile", icon: FileText },
];

/** Sent by the phone's + button on the masters page, which then opens its own form. */
export const ADD_MASTER = "jobtrak:add-master";

export function Nav({ email }: { email: string }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const [admin, setAdmin] = useState(false);
  const addJob = useAddJob();
  const { name } = useProfileName();
  const initials = (name.trim() ? name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("") : email[0]) ?? "?";

  useEffect(() => {
    isAdmin().then(setAdmin);
  }, []);

  useEffect(() => {
    const close = (e: MouseEvent) => menu.current && !menu.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const onMasters = pathname === "/masters";
  const isActive = (href: string) => pathname === href || pathname.startsWith(href + "/");
  const desktopLinks = LINKS.map((l) => (
    <Link
      key={l.href}
      href={l.href}
      className={`flex items-center gap-2 whitespace-nowrap rounded-full px-2.5 py-2 lg:px-3 xl:px-4 text-sm font-semibold transition ${
        isActive(l.href) ? "bg-brand-600 text-white" : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"
      }`}
    >
      {/* Tablets: words only, so every link fits. */}
      <l.icon className="hidden h-3.5 w-3.5 xl:block" />
      {l.short ? (
        <>
          <span className="xl:hidden">{l.short}</span>
          <span className="hidden xl:inline">{l.label}</span>
        </>
      ) : (
        l.label
      )}
    </Link>
  ));
  const tab = (l: (typeof LINKS)[number]) => {
    // On phones, masters live next to jobs under Tracker (see TrackSwitch).
    const active = isActive(l.href) || (l.href === "/tracker" && onMasters);
    return (
      <Link
        key={l.href}
        href={l.href}
        className={`flex flex-1 flex-col items-center gap-1 py-1 text-xs font-semibold transition ${active ? "text-brand-600" : "text-slate-500"}`}
        aria-current={active ? "page" : undefined}
      >
        <span className={`flex h-7 w-12 items-center justify-center rounded-full transition ${active ? "bg-brand-50" : ""}`}>
          <l.icon className="h-[18px] w-[18px]" strokeWidth={active ? 2.4 : 2} />
        </span>
        {l.short || l.label}
      </Link>
    );
  };

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-slate-200/70 bg-alu-200/85 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-[1600px] items-center gap-3 px-4 md:gap-5 sm:px-6 lg:px-10 2xl:px-12">
          <Link href="/dashboard" aria-label="JobTrak home">
            <Logo />
          </Link>
          <nav className="hidden flex-1 items-center gap-1 md:flex">{desktopLinks}</nav>
          <button onClick={() => addJob()} className="btn-accent ml-auto hidden rounded-full md:inline-flex" aria-label="Add job">
            <Plus className="h-3.5 w-3.5" /> <span className="hidden lg:inline">Add job</span>
          </button>
          <div className="relative ml-auto md:ml-0" ref={menu}>
            <button
              onClick={() => setOpen((o) => !o)}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-600 text-xs font-semibold uppercase text-white ring-2 ring-brand-100 transition hover:bg-brand-700"
              aria-label="Account menu"
              aria-expanded={open}
            >
              {initials}
            </button>
            {open && (
              <div className="absolute right-0 mt-2 w-64 animate-fade-up rounded-2xl border border-slate-100 bg-alu-50 p-2 shadow-lift">
                <div className="px-3 py-2">
                  <div className="truncate text-sm font-semibold text-slate-900">{name || "Add your name"}</div>
                  <div className="truncate text-xs text-slate-500">{email}</div>
                </div>
                <Link
                  href="/profile"
                  onClick={() => setOpen(false)}
                  className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-50 md:hidden"
                >
                  <FileText className="h-3.5 w-3.5" /> Profile
                </Link>
                <Link
                  href="/settings"
                  onClick={() => setOpen(false)}
                  className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-50"
                >
                  <Settings className="h-3.5 w-3.5" /> Account settings
                </Link>
                {admin && (
                  <Link
                    href="/admin"
                    onClick={() => setOpen(false)}
                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-50"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" /> Admin
                  </Link>
                )}
                <button
                  onClick={() => supabase.auth.signOut()}
                  className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-50"
                >
                  <LogOut className="h-3.5 w-3.5" /> Sign out
                </button>
              </div>
            )}
          </div>
        </div>
      </header>
      {/* Phone: tab bar at the bottom, with Add job in the middle */}
      <nav
        className="fixed inset-x-0 bottom-0 z-40 flex items-end border-t border-slate-200/70 bg-alu-100/95 px-1 pb-[max(0.35rem,env(safe-area-inset-bottom))] pt-1 backdrop-blur md:hidden"
        aria-label="Main"
      >
        {tab(LINKS[0])}
        {tab(LINKS[1])}
        <div className="flex flex-1 justify-center">
          <button
            onClick={() => (onMasters ? window.dispatchEvent(new Event(ADD_MASTER)) : addJob())}
            className="-mt-5 flex h-12 w-12 items-center justify-center rounded-full bg-accent-500 text-white shadow-lift ring-4 ring-alu-100 transition-transform duration-300 ease-spring active:scale-[0.86] active:duration-100"
            aria-label={onMasters ? "Add program" : "Add job"}
          >
            <Plus className="h-6 w-6" />
          </button>
        </div>
        {tab(LINKS[2])}
        {tab(LINKS[3])}
      </nav>
    </>
  );
}

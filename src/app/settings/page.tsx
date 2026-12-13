"use client";

import Link from "next/link";
import { ArrowRight, Settings as SettingsIcon, UserRound } from "lucide-react";
import { PageHeader } from "@/components/ui";
import { NameForm } from "@/components/ProfileName";
import { useProfileName } from "@/lib/profile";

export default function SettingsPage() {
  const { email } = useProfileName();
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader icon={SettingsIcon} eyebrow="Settings" title="Account settings" subtitle="Your name and sign-in." />
      <section className="card mb-4">
        <h2 className="mb-3 flex items-center gap-2 font-semibold text-slate-900">
          <UserRound className="h-3.5 w-3.5 text-brand-600" /> Account
        </h2>
        <NameForm />
        <p className="mt-3 text-xs text-slate-500">Signed in as {email}</p>
      </section>
      <Link href="/profile" className="card flex items-center justify-between gap-3 transition hover:ring-1 hover:ring-brand-200">
        <span>
          <span className="block font-semibold text-slate-900">Your profile</span>
          <span className="block text-sm text-slate-500">Experience, projects, skills and education. Every job check uses it.</span>
        </span>
        <ArrowRight className="h-5 w-5 shrink-0 text-brand-600" />
      </Link>
    </div>
  );
}

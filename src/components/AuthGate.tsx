"use client";

import { recordLogin } from "@/lib/db";
import { sessionIdFromToken } from "@/lib/device";
import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { BarChart3, ClipboardList, ScanSearch, Sparkles } from "lucide-react";
import { supabase, supabaseConfigured } from "@/lib/supabase";
import { Nav } from "./Nav";
import { Logo, Spinner, ToastProvider } from "./ui";
import { AddJobProvider } from "./JobForm";

/** Shows the sign-in screen until the user is signed in, then the app. */
export function AuthGate({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined);

  useEffect(() => {
    if (!supabaseConfigured) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  // Note each new sign-in (device, browser, place) for the Admin page.
  const sessionKey = session ? sessionIdFromToken(session.access_token) : null;
  useEffect(() => {
    if (sessionKey) recordLogin(sessionKey);
  }, [sessionKey]);

  if (!supabaseConfigured) {
    return (
      <div className="flex min-h-screen items-center justify-center px-4">
        <div className="card max-w-md">
          <Logo />
          <h1 className="mt-6 text-lg font-display font-bold">Almost there</h1>
          <p className="mt-2 text-sm text-slate-500">
            Add <code className="rounded bg-slate-100 px-1">NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
            <code className="rounded bg-slate-100 px-1">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> to your environment variables,
            then redeploy. The README has the steps.
          </p>
        </div>
      </div>
    );
  }
  if (session === undefined) {
    return (
      <div className="flex min-h-screen items-center justify-center text-brand-600">
        <Spinner className="h-6 w-6" />
      </div>
    );
  }
  if (!session) return <SignIn />;

  return (
    <ToastProvider>
      <AddJobProvider>
      <div className="min-h-screen">
        <Nav email={session.user.email ?? ""} />
        <main className="mx-auto max-w-[1600px] px-4 pb-28 pt-6 sm:px-6 md:pb-20 md:pt-10 lg:px-10 2xl:px-12">{children}</main>
      </div>
      </AddJobProvider>
    </ToastProvider>
  );
}

const FEATURES = [
  { icon: ClipboardList, title: "Track every application", text: "Add jobs in seconds or import your spreadsheet." },
  { icon: BarChart3, title: "Know your odds", text: "See how many applications it takes to land an interview." },
  { icon: ScanSearch, title: "Beat the ATS", text: "Check your resume against any job before you apply." },
];

function SignIn() {
  const [mode, setMode] = useState<"in" | "up">("in");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; error?: boolean; taken?: boolean } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const res =
      mode === "in"
        ? await supabase.auth.signInWithPassword({ email: email.trim(), password })
        : await supabase.auth.signUp({
            email,
            password,
            options: { emailRedirectTo: window.location.origin, data: { full_name: name.trim().replace(/\s+/g, " ") } },
          });
    setBusy(false);
    // Supabase never makes two accounts for one email. When the email is taken it
    // answers with a user that has no identities (or an "already registered" error).
    const taken =
      (mode === "up" && !res.error && res.data.user && (res.data.user.identities ?? []).length === 0) ||
      /already (registered|exists)/i.test(res.error?.message ?? "");
    if (taken) {
      setMsg({ text: "An account with this email already exists. Sign in with it instead.", error: true, taken: true });
    } else if (res.error) setMsg({ text: res.error.message, error: true });
    else if (mode === "up" && !res.data.session) setMsg({ text: "Check your email to confirm your account, then sign in." });
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="flex flex-col bg-white px-6 py-8 sm:px-12">
        <Logo />
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-12">
          <h1 className="text-3xl font-display font-bold tracking-tight text-slate-900">
            {mode === "in" ? "Welcome back" : "Create your account"}
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            {mode === "in" ? "Sign in to see your job search." : "Free. Takes 30 seconds."}
          </p>
          <form onSubmit={submit} className="mt-8 space-y-4">
            {mode === "up" && (
              <div className="animate-fade-up">
                <label className="label" htmlFor="name">Full name</label>
                <input id="name" className="input" autoComplete="name" placeholder="Ali Nadeer" required value={name} onChange={(e) => setName(e.target.value)} />
                <p className="mt-1 text-xs text-slate-500">Used to name your CV downloads.</p>
              </div>
            )}
            <div>
              <label className="label" htmlFor="email">Email</label>
              <input id="email" className="input" type="email" autoComplete="email" placeholder="you@example.com" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="password">Password</label>
              <input
                id="password"
                className="input"
                type="password"
                autoComplete={mode === "in" ? "current-password" : "new-password"}
                placeholder={mode === "up" ? "At least 6 characters" : "••••••••"}
                minLength={6}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            <button className="btn-primary w-full py-3" disabled={busy}>
              {busy && <Spinner />}
              {mode === "in" ? "Sign in" : "Create account"}
            </button>
          </form>
          {msg && (
            <div className={`mt-4 rounded-xl px-4 py-3 text-sm ${msg.error ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-700"}`}>
              {msg.text}
              {msg.taken && (
                <button
                  className="mt-1 block font-semibold underline"
                  onClick={() => {
                    setMode("in");
                    setMsg(null);
                  }}
                >
                  Sign in with this email
                </button>
              )}
            </div>
          )}
          <p className="mt-6 text-center text-sm text-slate-500">
            {mode === "in" ? "New here? " : "Already have an account? "}
            <button className="font-semibold text-brand-600 hover:text-brand-700" onClick={() => { setMode(mode === "in" ? "up" : "in"); setMsg(null); }}>
              {mode === "in" ? "Create an account" : "Sign in"}
            </button>
          </p>
        </div>
      </div>

      <div className="relative hidden overflow-hidden border-l border-slate-100 bg-slate-50 lg:flex lg:items-center lg:justify-center">
        <div className="absolute -right-24 -top-24 h-80 w-80 hidden" />
        <div className="relative w-full max-w-md px-10">
          <div className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-xs font-semibold text-brand-600 shadow-card">
            <Sparkles className="h-3.5 w-3.5" /> Your job search, in one place
          </div>
          <h2 className="mt-5 text-3xl font-display font-bold leading-tight tracking-tight text-slate-900">Apply smarter, not just more.</h2>
          <div className="mt-8 grid grid-cols-2 gap-3">
            <div className="card p-4">
              <div className="text-xs text-slate-500">Interview odds</div>
              <div className="mt-1 text-2xl font-display font-bold text-slate-900">1 in 12</div>
              <div className="text-xs text-emerald-600">↑ better than last month</div>
            </div>
            <div className="card p-4">
              <div className="text-xs text-slate-500">This week</div>
              <div className="mt-1 text-2xl font-display font-bold text-slate-900">9 apps</div>
              <div className="mt-2 flex h-6 items-end gap-1">
                {[3, 5, 2, 6, 4, 7, 9].map((h, i) => (
                  <span key={i} className="w-full rounded-t bg-brand-600" style={{ height: `${(h / 9) * 100}%` }} />
                ))}
              </div>
            </div>
          </div>
          <ul className="mt-8 space-y-5">
            {FEATURES.map((f) => (
              <li key={f.title} className="flex gap-3">
                <span className="mt-1 rounded-xl bg-white p-2 text-brand-600 shadow-card">
                  <f.icon className="h-3.5 w-3.5" />
                </span>
                <div>
                  <div className="text-sm font-semibold text-slate-900">{f.title}</div>
                  <div className="text-sm text-slate-500">{f.text}</div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

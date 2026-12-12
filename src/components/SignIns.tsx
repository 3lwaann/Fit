"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, LogOut, MapPin, MonitorSmartphone, ShieldCheck, Smartphone } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { deviceId, loginHistory, mySessions, signOutOtherDevices, type ActiveSession, type LoginEvent } from "@/lib/db";
import { describeDevice, sessionIdFromToken } from "@/lib/device";
import { Spinner, useToast } from "./ui";

const ago = (iso: string) => {
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  if (s < 90) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  if (s < 86400 * 30) return `${Math.round(s / 86400)} days ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
};
const when = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

let regions: Intl.DisplayNames | null = null;
const countryName = (code: string | null) => {
  if (!code) return "";
  try {
    regions ??= new Intl.DisplayNames(undefined, { type: "region" });
    return regions.of(code.toUpperCase()) ?? code;
  } catch {
    return code;
  }
};
const place = (e: { city: string | null; country: string | null }) => [e.city, countryName(e.country)].filter(Boolean).join(", ");
const isPhone = (d: string) => /iPhone|Android phone/.test(d);

/** Where your account is signed in now, and every sign-in recorded so far. */
export function SignIns() {
  const toast = useToast();
  const [sessions, setSessions] = useState<ActiveSession[] | null | undefined>(undefined);
  const [history, setHistory] = useState<LoginEvent[] | null | undefined>(undefined);
  const [current, setCurrent] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    setCurrent(sessionIdFromToken(data.session?.access_token));
    const [s, h] = await Promise.all([mySessions(), loginHistory()]);
    setSessions(s);
    setHistory(h);
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  if (sessions === undefined || history === undefined) {
    return (
      <section className="card flex items-center gap-2 text-sm text-slate-500">
        <Spinner /> Checking your sign-ins…
      </section>
    );
  }

  if (sessions === null && history === null) {
    return (
      <section className="card text-sm text-slate-600">
        <h2 className="flex items-center gap-2 text-[15px] font-semibold text-slate-950">
          <ShieldCheck className="h-4 w-4 text-slate-400" /> Your sign-ins
        </h2>
        <p className="mt-2">
          One step left: open Supabase, go to <b>SQL Editor</b>, paste the <b>Sign-ins and devices</b> part of{" "}
          <code className="rounded bg-slate-100 px-1">supabase/schema.sql</code> and press Run. Then reload this page.
        </p>
      </section>
    );
  }

  const others = (sessions ?? []).filter((s) => s.id !== current);
  const mine = deviceId();
  // A device's first sign-in in the history is a "new device".
  const firstSeen = new Map<string, number>();
  for (const e of [...(history ?? [])].reverse()) if (e.device_id && !firstSeen.has(e.device_id)) firstSeen.set(e.device_id, e.id);

  async function signOutOthers() {
    if (!confirm("Sign out every other device? You stay signed in here.")) return;
    setBusy(true);
    try {
      await signOutOtherDevices();
      toast("Signed out all other devices");
      await load();
    } catch (e) {
      toast((e as Error).message, true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-[15px] font-semibold text-slate-950">
            <ShieldCheck className="h-4 w-4 text-slate-400" /> Your sign-ins
          </h2>
          <p className="mt-0.5 text-[13px] text-slate-500">
            {others.length === 0
              ? "Only this device is signed in to your account."
              : `${others.length} other device${others.length === 1 ? " is" : "s are"} signed in to your account.`}
          </p>
        </div>
        {others.length > 0 && (
          <button className="btn-secondary tap text-sm" onClick={signOutOthers} disabled={busy}>
            {busy ? <Spinner /> : <LogOut className="h-4 w-4" />} Sign out other devices
          </button>
        )}
      </div>

      {sessions && (
        <>
          <div className="eyebrow mb-2 mt-5">Signed in now</div>
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {sessions.map((s) => {
              const d = describeDevice(s.user_agent);
              const here = s.id === current;
              const Icon = isPhone(d) ? Smartphone : MonitorSmartphone;
              return (
                <li key={s.id} className={`flex items-center gap-3 px-3 py-2.5 ${here ? "" : "bg-amber-50/40"}`}>
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-sm font-medium text-slate-900">
                      {d}
                      {here ? (
                        <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand-700">This device</span>
                      ) : (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">Another device</span>
                      )}
                    </div>
                    <div className="text-xs leading-relaxed text-slate-500">
                      Signed in {when(s.created_at)} · active {ago(s.last_active)}
                      {s.ip ? ` · IP ${s.ip}` : ""}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {history && history.length > 0 && (
        <>
          <div className="eyebrow mb-2 mt-5">Sign-in history</div>
          <ul className="divide-y divide-slate-100">
            {history.map((e) => {
              const isNew = e.device_id && firstSeen.get(e.device_id) === e.id && e.device_id !== mine && history.length > 1;
              return (
                <li key={e.id} className="py-2 text-sm sm:flex sm:items-center sm:gap-3">
                  <span className="hidden w-40 shrink-0 font-mono text-[12px] tabular-nums text-slate-500 sm:block">{when(e.created_at)}</span>
                  <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 text-slate-800">
                    <span>{e.device ?? "Unknown device"}</span>
                    {e.device_id === mine && <span className="whitespace-nowrap text-[11px] text-slate-400">this device</span>}
                    {isNew && (
                      <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                        <AlertTriangle className="h-3 w-3" /> New device
                      </span>
                    )}
                  </span>
                  <span className="mt-0.5 flex flex-wrap items-center gap-x-1 text-xs text-slate-500 sm:mt-0">
                    <span className="font-mono text-[11px] tabular-nums sm:hidden">{when(e.created_at)} ·</span>
                    {place(e) && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3 w-3" /> {place(e)}
                      </span>
                    )}
                    {e.ip && <span className="font-mono text-[11px] text-slate-400">· {e.ip}</span>}
                  </span>
                </li>
              );
            })}
          </ul>
        </>
      )}

      <p className="mt-4 text-[11.5px] leading-relaxed text-slate-400">
        Don&apos;t know a device? Press &quot;Sign out other devices&quot;, then change your password. Places are rough, based on the
        internet connection.
      </p>
    </section>
  );
}

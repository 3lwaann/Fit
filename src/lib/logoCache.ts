"use client";

import { useEffect, useState } from "react";
import { supabase } from "./supabase";
import { post } from "./db";
import { logoKey } from "./logo";

// Company logos, found once and saved.
// 1. In memory and in this browser (instant).
// 2. The company_logos table (saved for this account, works on every device).
// 3. Otherwise /api/logo searches (company site, LinkedIn), and the result is saved.
// A company with no logo is remembered too and tried again after RETRY_DAYS.

type Entry = { logo: string | null; t: number };
const RETRY_DAYS = 14;
const LS = "jobfit-logos-v1";

const mem = new Map<string, Entry>();
const listeners = new Map<string, Set<() => void>>();
const pending = new Map<string, { company: string; link?: string; location?: string }>();
let loaded = false;
let flushTimer: ReturnType<typeof setTimeout> | null = null;

function loadLocal() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const raw = JSON.parse(localStorage.getItem(LS) ?? "{}") as Record<string, Entry>;
    for (const [k, v] of Object.entries(raw)) mem.set(k, v);
  } catch {
    /* ignore */
  }
}

// Many logos can resolve at once. Write the cache once per burst, not once per logo.
let saveTimer: ReturnType<typeof setTimeout> | null = null;
function saveLocal() {
  if (typeof window === "undefined" || saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      localStorage.setItem(LS, JSON.stringify(Object.fromEntries(mem)));
    } catch {
      /* storage full: memory still works */
    }
  }, 400);
}

const fresh = (e: Entry | undefined) => !!e && (e.logo !== null || Date.now() - e.t < RETRY_DAYS * 864e5);

function set(key: string, logo: string | null, save: boolean, t = Date.now()) {
  mem.set(key, { logo, t });
  saveLocal();
  listeners.get(key)?.forEach((f) => f());
  if (save) {
    supabase
      .from("company_logos")
      .upsert({ key, logo, updated_at: new Date(t).toISOString() }, { onConflict: "user_id,key" })
      .then(() => {});
  }
}

/** Save a logo we already have (for example from a LinkedIn job page). */
export function rememberLogo(company: string, link: string | undefined, logo: string | null | undefined) {
  const key = logoKey(company, link);
  if (key && logo) set(key, logo, true);
}

// Search a few at a time so a long tracker doesn't flood the server.
const queue: { key: string; company: string; link?: string; location?: string }[] = [];
let running = 0;
function pump() {
  while (running < 3 && queue.length) {
    const job = queue.shift()!;
    running++;
    post<{ logo: string | null }>("/api/logo", { company: job.company, link: job.link, location: job.location })
      .then((d) => set(job.key, d.logo, true))
      .catch(() => mem.set(job.key, { logo: null, t: Date.now() })) // offline: try next visit
      .finally(() => {
        running--;
        pump();
      });
  }
}

async function flush() {
  flushTimer = null;
  const batch = new Map(pending);
  pending.clear();
  const keys = [...batch.keys()];
  const found = new Set<string>();
  for (let i = 0; i < keys.length; i += 100) {
    const { data } = await supabase
      .from("company_logos")
      .select("key, logo, updated_at")
      .in("key", keys.slice(i, i + 100));
    for (const row of Array.isArray(data) ? data : []) {
      const e = { logo: row.logo as string | null, t: Date.parse(row.updated_at as string) };
      if (!fresh(e)) continue;
      found.add(row.key as string);
      mem.set(row.key as string, e);
      listeners.get(row.key as string)?.forEach((f) => f());
    }
  }
  saveLocal();
  for (const [key, v] of batch) if (!found.has(key)) queue.push({ key, ...v });
  pump();
}

function request(key: string, company: string, link?: string, location?: string) {
  if (pending.has(key) || queue.some((q) => q.key === key)) return;
  pending.set(key, { company, link, location });
  if (!flushTimer) flushTimer = setTimeout(flush, 30);
}

/** The saved logo for a company (data URL), or null while unknown or when there is none. */
export function useLogo(company: string, link?: string, location?: string): string | null {
  const key = logoKey(company || "", link);
  const [, tick] = useState(0);

  useEffect(() => {
    if (!key) return;
    loadLocal();
    const f = () => tick((n) => n + 1);
    if (!listeners.has(key)) listeners.set(key, new Set());
    listeners.get(key)!.add(f);
    if (!fresh(mem.get(key))) request(key, company, link, location);
    else f();
    return () => {
      listeners.get(key)?.delete(f);
    };
  }, [key, company, link, location]);

  return key ? mem.get(key)?.logo ?? null : null;
}

/** Fix a wrong logo: use the icon of the website the user typed. Returns false if none was found. */
export async function setLogoFromSite(company: string, link: string | undefined, site: string): Promise<boolean> {
  const key = logoKey(company, link);
  if (!key) return false;
  const d = await post<{ logo: string | null }>("/api/logo", { company, link, site });
  if (!d.logo) return false;
  set(key, d.logo, true);
  return true;
}

/** Remove a wrong logo and show the first letter instead. */
export function clearLogo(company: string, link?: string) {
  const key = logoKey(company, link);
  // Dated far ahead so it isn't searched again in 14 days.
  if (key) set(key, null, true, Date.now() + 10 * 365 * 864e5);
}

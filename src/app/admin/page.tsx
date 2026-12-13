"use client";

import { useEffect, useState } from "react";
import { isAdmin, listUsers, type AdminUser } from "@/lib/db";
import { SignIns } from "@/components/SignIns";

const DAY = 86_400_000;
const fmt = (d: string | null) =>
  d ? new Date(d).toLocaleString(undefined, { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "Never";

export default function AdminPage() {
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [state, setState] = useState<"loading" | "denied" | "ok" | string>("loading");

  useEffect(() => {
    (async () => {
      try {
        if (!(await isAdmin())) return setState("denied");
        setUsers(await listUsers());
        setState("ok");
      } catch (e) {
        setState((e as Error).message);
      }
    })();
  }, []);

  if (state === "loading") return <p className="text-sm text-slate-500">Loading…</p>;
  if (state === "denied") return <p className="text-sm text-slate-500">This page is for admins only.</p>;
  if (state !== "ok" || !users) return <p className="text-sm text-red-600">{state}</p>;

  const since = (days: number, key: "signed_up" | "last_sign_in") =>
    users.filter((u) => u[key] && Date.now() - Date.parse(u[key]!) < days * DAY).length;

  return (
    <div className="space-y-6">
      <SignIns />
      <div>
      <h1 className="text-xl font-display font-bold text-slate-900">Admin: users</h1>
      <p className="mt-1 text-sm text-slate-500">
        {users.length} users · {since(7, "signed_up")} new in the last 7 days · {since(7, "last_sign_in")} signed in in the last 7 days
      </p>
      <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs text-slate-500">
            <tr>
              <th className="px-3 py-2">Email</th>
              <th className="px-3 py-2">Signed up</th>
              <th className="px-3 py-2">Last sign in</th>
              <th className="px-3 py-2">Email confirmed</th>
              <th className="px-3 py-2 text-right">Jobs</th>
              <th className="px-3 py-2 text-right">Checks</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-t border-slate-100">
                <td className="px-3 py-2 text-slate-900">{u.email}</td>
                <td className="whitespace-nowrap px-3 py-2 text-slate-500">{fmt(u.signed_up)}</td>
                <td className="whitespace-nowrap px-3 py-2 text-slate-500">{fmt(u.last_sign_in)}</td>
                <td className="px-3 py-2 text-slate-500">{u.confirmed ? "Yes" : "No"}</td>
                <td className="px-3 py-2 text-right tabular-nums">{u.jobs}</td>
                <td className="px-3 py-2 text-right tabular-nums">{u.analyses}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      </div>
    </div>
  );
}

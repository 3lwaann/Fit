"use client";

import { useEffect, useState } from "react";
import { supabase } from "./supabase";

// The user's name lives in their Supabase account (user metadata), so it needs
// no extra table. It names downloads: "Ali Nadeer" → ali_nadeer_cv.pdf.

export function useProfileName(): { name: string; email: string; ready: boolean } {
  const [state, setState] = useState({ name: "", email: "", ready: false });
  useEffect(() => {
    const read = (u: { email?: string; user_metadata?: Record<string, unknown> } | null | undefined) =>
      setState({
        name: typeof u?.user_metadata?.full_name === "string" ? (u.user_metadata.full_name as string) : "",
        email: u?.email ?? "",
        ready: true,
      });
    supabase.auth.getSession().then(({ data }) => read(data.session?.user));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => read(s?.user));
    return () => data.subscription.unsubscribe();
  }, []);
  return state;
}

export async function saveProfileName(name: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({ data: { full_name: name.trim().replace(/\s+/g, " ") } });
  if (error) throw new Error(error.message);
}

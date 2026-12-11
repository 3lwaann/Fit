import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Browser client. The anon key is meant to be public: Row Level Security in
// supabase/schema.sql is what keeps each user's data private.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const supabaseConfigured = Boolean(url && anonKey);

export const supabase: SupabaseClient = supabaseConfigured
  ? createClient(url!, anonKey!)
  : (null as unknown as SupabaseClient);

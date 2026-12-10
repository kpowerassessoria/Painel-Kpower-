// Supabase client for the Vercel panel.
//
// The Project URL and the publishable (anon) key NEVER live in the code.
// They come from the Vercel environment variables
// NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY, baked into
// config.js by build.js at deploy time — or, only when the env vars are
// missing, from values the user pastes on the setup screen (kept only in
// this browser's localStorage). The secret key (service_role /
// sb_secret_) is refused everywhere: it must never be used here.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

declare global {
  interface Window {
    __SUPABASE_URL?: string;
    __SUPABASE_ANON_KEY?: string;
  }
}

export function getSupabaseConfig(): { url: string; key: string } {
  const url =
    (typeof window !== "undefined" && window.__SUPABASE_URL) ||
    localStorage.getItem("kpower_supabase_url") ||
    "";
  const key =
    (typeof window !== "undefined" && window.__SUPABASE_ANON_KEY) ||
    localStorage.getItem("kpower_supabase_key") ||
    "";
  return { url: url.trim(), key: key.trim() };
}

export function isSupabaseConfigured(): boolean {
  const { url, key } = getSupabaseConfig();
  return url.length > 0 && key.length > 0;
}

let client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient {
  if (!client) {
    const { url, key } = getSupabaseConfig();
    if (!url || !key) {
      throw new Error(
        "Supabase não configurado: falta a URL ou a chave publicável.",
      );
    }
    client = createClient(url, key);
  }
  return client;
}

/** Refuses the secret key: only the publishable (anon) key may be used. */
export function isSecretKey(key: string): boolean {
  const k = key.trim();
  return (
    k.startsWith("sb_secret_") || k.toLowerCase().includes("service_role")
  );
}

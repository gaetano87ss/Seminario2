import { createBrowserClient } from "@supabase/ssr";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export function isSupabaseConfigured(): boolean {
  return Boolean(url && anonKey && url.startsWith("http"));
}

/** Client per il browser: sessione persistita in cookie (SSR) e in localStorage. */
export function createClient() {
  if (!url || !anonKey) {
    throw new Error(
      "Supabase non configurato: imposta NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY (vedi .env.example).",
    );
  }
  return createBrowserClient(url, anonKey, {
    cookieOptions: { maxAge: 60 * 60 * 24 * 400, sameSite: "lax", path: "/" },
  });
}

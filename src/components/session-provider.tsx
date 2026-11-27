"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import type { CommissionLevel, Profile, SessionUser } from "@/lib/types";
import { errorMessage } from "@/lib/utils";

interface SessionContextValue {
  supabase: SupabaseClient | null;
  loading: boolean;
  user: SessionUser | null;
  error: string | null;
  reload: () => Promise<void>;
  signOut: () => Promise<void>;
  updateProfile: (patch: Partial<Pick<Profile, "first_name" | "last_name" | "diocese" | "course_year" | "phone">>) => Promise<void>;
  hasCommission: (slug: string) => boolean;
  commissionLevel: (slug: string) => CommissionLevel | null;
}

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const supabase = useMemo(() => {
    try {
      return createClient();
    } catch {
      return null;
    }
  }, []);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);

  const load = useCallback(
    async (showSpinner = false) => {
      if (!supabase) {
        setLoading(false);
        setError("Supabase non configurato.");
        return;
      }
      if (showSpinner) setLoading(true);
      try {
        const {
          data: { user: authUser },
          error: authError,
        } = await supabase.auth.getUser();
        if (authError) throw authError;

        if (!authUser) {
          if (mounted.current) {
            setUser(null);
            setError(null);
          }
          return;
        }

        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("*")
          .eq("id", authUser.id)
          .maybeSingle();

        if (profileError) throw profileError;
        if (!profile) {
          if (mounted.current) {
            setUser(null);
            setError(
              "Profilo non trovato. Se ti sei appena registrato, esci e accedi di nuovo; altrimenti contatta il Rettore.",
            );
          }
          return;
        }

        const { data: memberships, error: memError } = await supabase
          .from("commission_members")
          .select("commission_id, level, commissions ( slug, name )")
          .eq("user_id", authUser.id);

        if (memError) throw memError;

        const commissions = (memberships ?? []).map((row) => {
          const c = row.commissions as unknown as { slug: string; name: string } | null;
          return {
            commission_id: row.commission_id as string,
            level: row.level as CommissionLevel,
            slug: c?.slug ?? "",
            name: c?.name ?? "",
          };
        });

        if (mounted.current) {
          setUser({ profile: profile as Profile, commissions });
          setError(null);
        }
      } catch (e) {
        if (mounted.current) setError(errorMessage(e));
      } finally {
        if (mounted.current) setLoading(false);
      }
    },
    [supabase],
  );

  useEffect(() => {
    mounted.current = true;
    // caricamento differito al tick successivo (evita setState sincrono nell'effetto)
    const initial = setTimeout(() => void load(true), 0);
    if (!supabase) {
      clearTimeout(initial);
      return;
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        setUser(null);
        setLoading(false);
      } else if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED" || event === "USER_UPDATED") {
        void load(false);
      }
    });

    // Riavvio del telefono / ritorno in foreground: i dati vengono riletti dal DB.
    const onVisible = () => {
      if (document.visibilityState === "visible") void load(false);
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      clearTimeout(initial);
      mounted.current = false;
      subscription.unsubscribe();
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [supabase, load]);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setUser(null);
    router.replace("/login");
    router.refresh();
  }, [supabase, router]);

  const updateProfile = useCallback<SessionContextValue["updateProfile"]>(
    async (patch) => {
      if (!supabase || !user) throw new Error("Utente non autenticato.");
      const { error: updError } = await supabase.from("profiles").update(patch).eq("id", user.profile.id);
      if (updError) throw updError;
      setUser({ ...user, profile: { ...user.profile, ...patch } });
    },
    [supabase, user],
  );

  const value = useMemo<SessionContextValue>(
    () => ({
      supabase,
      loading,
      user,
      error,
      reload: () => load(true),
      signOut,
      updateProfile,
      hasCommission: (slug: string) => !!user?.commissions.some((c) => c.slug === slug),
      commissionLevel: (slug: string) => user?.commissions.find((c) => c.slug === slug)?.level ?? null,
    }),
    [supabase, loading, user, error, load, signOut, updateProfile],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession deve essere usato dentro <SessionProvider>.");
  return ctx;
}

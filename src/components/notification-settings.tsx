"use client";

import { useCallback, useEffect, useState } from "react";
import { Bell, BellOff, BellRing } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Card, SectionHeader } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/form";

type State = "unsupported" | "insecure" | "default" | "granted" | "denied" | "working";

/** Chiave pubblica VAPID (impostata in NEXT_PUBLIC_VAPID_PUBLIC_KEY). */
const VAPID_PUBLIC = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

function base64ToUint8Array(base64: string): Uint8Array {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export function NotificationSettings({
  userId,
  supabase,
}: {
  userId: string;
  supabase: SupabaseClient | null;
}) {
  const [state, setState] = useState<State>("default");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      if (typeof window === "undefined" || !("Notification" in window)) {
        setState("unsupported");
        return;
      }
      if (!window.isSecureContext) {
        setState("insecure");
        return;
      }
      setState(Notification.permission as State);
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const enable = useCallback(async () => {
    setErr(null);
    setMsg(null);
    setState("working");
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission as State);
        setErr(
          permission === "denied"
            ? "Hai bloccato le notifiche per questo sito. Riattivale dalle impostazioni del telefono, sezione Notifiche → Seminario."
            : "Permesso non concesso.",
        );
        return;
      }
      setState("granted");

      // Se il server non ha ancora le chiavi push, le notifiche restano locali
      if (!VAPID_PUBLIC) {
        setMsg(
          "Notifiche attive su questo dispositivo. Le notifiche in tempo reale da tutti i dispositivi si attivano quando il servizio è configurato (manca la chiave del server).",
        );
        return;
      }

      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: base64ToUint8Array(VAPID_PUBLIC) as unknown as BufferSource,
      });
      const json = sub.toJSON() as { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
      if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) throw new Error("Abbonamento push incompleto.");

      if (supabase) {
        const { error } = await supabase.from("push_subscriptions").upsert(
          {
            user_id: userId,
            endpoint: json.endpoint,
            p256dh: json.keys.p256dh,
            auth: json.keys.auth,
            user_agent: navigator.userAgent.slice(0, 200),
            last_seen_at: new Date().toISOString(),
          },
          { onConflict: "endpoint" },
        );
        if (error) throw error;
      }
      setMsg("Notifiche attive: riceverai un avviso sul telefono a ogni comunicazione pubblicata.");
    } catch (e) {
      setState("default");
      setErr(e instanceof Error ? e.message : "Non è stato possibile attivare le notifiche.");
    }
  }, [supabase, userId]);

  const disable = useCallback(async () => {
    setErr(null);
    setMsg(null);
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        const endpoint = sub.endpoint;
        await sub.unsubscribe();
        if (supabase) await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);
      }
      setMsg("Notifiche disattivate su questo dispositivo.");
    } catch {
      setMsg("Notifiche disattivate.");
    }
  }, [supabase]);

  return (
    <Card>
      <SectionHeader
        title="Notifiche"
        subtitle="Ricevi un avviso sul telefono quando il Rettore o una commissione pubblicano una comunicazione."
        icon={<Bell size={18} className="text-oro" />}
      />
      <div className="space-y-3">
        {err && <Alert tone="danger">{err}</Alert>}
        {msg && <Alert tone="ok">{msg}</Alert>}

        {state === "unsupported" && (
          <Alert tone="warn">
            Questo browser non supporta le notifiche. Su iPhone apri l&apos;app dalla schermata Home (iOS 16.4 o
            successivo) e riprova.
          </Alert>
        )}
        {state === "insecure" && (
          <Alert tone="warn">
            Le notifiche richiedono la connessione sicura (https). Apri l&apos;app dall&apos;indirizzo ufficiale.
          </Alert>
        )}
        {state === "denied" && (
          <Alert tone="warn">
            Le notifiche sono bloccate per questo sito. Vai in Impostazioni del telefono → Notifiche → Seminario e
            riattivale.
          </Alert>
        )}

        {state === "granted" ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex items-center gap-1.5 text-sm font-medium text-notte">
              <BellRing size={15} className="text-ok" /> Notifiche attive
            </span>
            <Button size="sm" variant="ghost" icon={<BellOff size={14} />} onClick={() => void disable()}>
              Disattiva su questo dispositivo
            </Button>
          </div>
        ) : (
          <Button
            loading={state === "working"}
            icon={state !== "working" ? <Bell size={15} /> : undefined}
            onClick={() => void enable()}
            disabled={state === "unsupported" || state === "insecure" || state === "denied"}
          >
            Attiva le notifiche
          </Button>
        )}

        <p className="text-xs muted">
          Le notifiche compaiono anche quando l&apos;app è chiusa, purché il telefono sia connesso. Su Android ricorda di
          consentire le notifiche a «Seminario» nelle impostazioni del telefono.
        </p>
      </div>
    </Card>
  );
}

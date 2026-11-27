"use client";

import { useCallback, useEffect, useState } from "react";
import { Activity, AlertTriangle, Database, KeyRound, RefreshCw, Server, Terminal } from "lucide-react";
import { useSession } from "@/components/session-provider";
import { Badge, Card, EmptyState, SectionHeader, SkeletonList } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Alert, Field, TextInput } from "@/components/ui/form";
import { fetchErrorLogs, fetchHealth, fetchProfiles, fetchSettingsKeys } from "@/lib/queries";
import type { ErrorLogRow, HealthRow } from "@/lib/types";
import { errorMessage, formatDateTimeIt, rpcError, relativeTimeIt } from "@/lib/utils";

interface HealthResponse {
  status: string;
  timestamp?: string;
  latency_ms?: number;
  database?: { ok?: boolean; checked_at?: string; profiles?: number };
  message?: string;
  detail?: string;
}

export function DeveloperView() {
  const { supabase, user } = useSession();
  const [health, setHealth] = useState<HealthRow[]>([]);
  const [errors, setErrors] = useState<ErrorLogRow[]>([]);
  const [settings, setSettings] = useState<Array<{ key: string; updated_at: string; updated_by: string | null }>>([]);
  const [profilesCount, setProfilesCount] = useState<number | null>(null);
  const [endpoint, setEndpoint] = useState<HealthResponse | null>(null);
  const [endpointError, setEndpointError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [devPw, setDevPw] = useState("");
  const [devPwConfirm, setDevPwConfirm] = useState("");
  const [savingPw, setSavingPw] = useState(false);
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [pwErr, setPwErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    try {
      const [h, e, s, p] = await Promise.all([
        fetchHealth(supabase),
        fetchErrorLogs(supabase),
        fetchSettingsKeys(supabase),
        fetchProfiles(supabase),
      ]);
      setHealth(h);
      setErrors(e);
      setSettings(s);
      setProfilesCount(p.length);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    // caricamento differito: evita setState sincrono nel corpo dell'effetto
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  async function checkEndpoint() {
    setChecking(true);
    setEndpointError(null);
    setEndpoint(null);
    try {
      const res = await fetch("/api/health", { cache: "no-store" });
      const json = (await res.json()) as HealthResponse;
      setEndpoint(json);
      if (!res.ok) setEndpointError(`HTTP ${res.status} · ${json.message ?? json.detail ?? "risposta non valida"}`);
    } catch (e) {
      setEndpointError(errorMessage(e));
    } finally {
      setChecking(false);
    }
  }

  async function updateDevPassword() {
    if (!supabase) return;
    setPwErr(null);
    setPwMsg(null);
    if (devPw.length < 6) return setPwErr("La password deve avere almeno 6 caratteri.");
    if (devPw !== devPwConfirm) return setPwErr("Le due password non coincidono.");
    setSavingPw(true);
    try {
      const { error: err } = await supabase.rpc("aggiorna_password_ruolo", {
        p_key: "role_password_sviluppatore",
        p_new_password: devPw,
      });
      if (err) throw new Error(rpcError(err));
      setPwMsg("Password Sviluppatore aggiornata.");
      setDevPw("");
      setDevPwConfirm("");
      await load();
    } catch (e) {
      setPwErr(errorMessage(e));
    } finally {
      setSavingPw(false);
    }
  }

  const lastBeat = health[0];

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-amaranto/25 bg-amaranto/[0.05] px-3.5 py-2.5">
        <p className="flex items-center gap-2 text-xs font-semibold text-amaranto">
          <Terminal size={14} /> Area riservata al ruolo Seminarista e Sviluppatore
        </p>
        <p className="mt-1 text-[0.7rem] muted">
          Diagnostica del sistema, verifica dell&apos;endpoint anti-pausa, log errori e gestione della Password
          Sviluppatore. Nessun altro ruolo può accedere a questa sezione (UI e RLS).
        </p>
      </div>

      <SectionHeader
        title="Diagnostica"
        subtitle={user ? `Sessione: ${user.profile.email}` : undefined}
        action={
          <Button size="sm" variant="ghost" icon={<RefreshCw size={14} />} loading={loading} onClick={() => void load()}>
            Aggiorna
          </Button>
        }
      />

      {error && <Alert tone="danger">{error}</Alert>}
      {loading && <SkeletonList rows={3} />}

      {!loading && (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <Card className="text-center">
              <Database size={20} className="mx-auto text-oro" />
              <p className="mt-1 text-2xl font-bold text-notte">{profilesCount ?? "—"}</p>
              <p className="text-[0.7rem] muted">Profili attivi</p>
            </Card>
            <Card className="text-center">
              <Activity size={20} className="mx-auto text-oro" />
              <p className="mt-1 text-sm font-bold text-notte">{lastBeat ? relativeTimeIt(lastBeat.checked_at) : "nessun battito"}</p>
              <p className="text-[0.7rem] muted">Ultimo health check</p>
            </Card>
            <Card className="text-center">
              <AlertTriangle size={20} className="mx-auto text-oro" />
              <p className="mt-1 text-2xl font-bold text-notte">{errors.length}</p>
              <p className="text-[0.7rem] muted">Errori registrati</p>
            </Card>
          </div>

          <Card>
            <SectionHeader title="Endpoint anti-pausa" icon={<Server size={18} className="text-oro" />} />
            <div className="space-y-2">
              <p className="text-sm muted">
                <span className="font-mono text-xs">GET /api/health</span> esegue una query minima su Supabase e restituisce
                200 OK con timestamp. Configura GitHub Actions o UptimeRobot su questo URL (con{" "}
                <span className="font-mono text-xs">?token=…</span>) per evitare la sospensione del progetto gratuito.
              </p>
              <Button size="sm" loading={checking} onClick={() => void checkEndpoint()} icon={!checking ? <Activity size={14} /> : undefined}>
                Verifica ora
              </Button>
              {endpointError && <Alert tone="danger">{endpointError}</Alert>}
              {endpoint && (
                <div className="rounded-lg bg-notte px-3 py-2 font-mono text-[0.7rem] text-[#e8e0cf]">
                  <p>status: {endpoint.status}</p>
                  <p>timestamp: {endpoint.timestamp}</p>
                  {typeof endpoint.latency_ms === "number" && <p>latency_ms: {endpoint.latency_ms}</p>}
                  {endpoint.database && <p>database: {JSON.stringify(endpoint.database)}</p>}
                </div>
              )}
            </div>
          </Card>

          <Card>
            <SectionHeader title="Storico health check" />
            {health.length === 0 && <EmptyState title="Nessun battito registrato" description="Esegui la verifica dell'endpoint per registrare il primo health check." />}
            <div className="space-y-1.5">
              {health.map((h) => (
                <div key={h.id} className="flex items-center justify-between rounded-lg border border-avorio-3 px-3 py-1.5 text-xs">
                  <span className="font-mono text-ardesia">{formatDateTimeIt(h.checked_at)}</span>
                  <span className="flex items-center gap-2">
                    <span className="text-ardesia-2">{h.source}</span>
                    <Badge tone={h.status === "ok" ? "ok" : "danger"}>{h.status}</Badge>
                  </span>
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <SectionHeader title="Log errori applicativi" />
            {errors.length === 0 && <EmptyState title="Nessun errore registrato" description="La tabella error_logs è vuota: buon segno." />}
            <div className="space-y-1.5">
              {errors.map((e) => (
                <div key={e.id} className="rounded-lg border border-avorio-3 px-3 py-2">
                  <p className="text-xs font-semibold text-danger">{e.message}</p>
                  <p className="text-[0.65rem] muted">
                    {formatDateTimeIt(e.created_at)}
                    {e.context ? ` · ${JSON.stringify(e.context).slice(0, 120)}` : ""}
                  </p>
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <SectionHeader title="Configurazione password di ruolo" icon={<KeyRound size={18} className="text-oro" />} />
            <div className="space-y-1.5">
              {settings.map((s) => (
                <div key={s.key} className="flex items-center justify-between rounded-lg border border-avorio-3 px-3 py-1.5 text-xs">
                  <span className="font-mono text-ardesia">{s.key}</span>
                  <span className="muted">agg. {relativeTimeIt(s.updated_at)}</span>
                </div>
              ))}
            </div>
            <p className="mt-2 text-[0.7rem] muted">
              Gli hash non sono mai leggibili dal browser: la verifica avviene esclusivamente nella funzione RPC{" "}
              <span className="font-mono">registra_utente</span>.
            </p>
          </Card>

          <Card className="border-l-4 border-l-amaranto">
            <SectionHeader title="Password Sviluppatore" icon={<KeyRound size={18} className="text-amaranto" />} />
            <div className="space-y-3">
              {pwErr && <Alert tone="danger">{pwErr}</Alert>}
              {pwMsg && <Alert tone="ok">{pwMsg}</Alert>}
              <p className="text-xs muted">Modificabile esclusivamente dal ruolo Seminarista e Sviluppatore.</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Nuova password" required>
                  <TextInput type="password" autoComplete="new-password" value={devPw} onChange={(e) => setDevPw(e.target.value)} />
                </Field>
                <Field label="Conferma" required>
                  <TextInput type="password" autoComplete="new-password" value={devPwConfirm} onChange={(e) => setDevPwConfirm(e.target.value)} />
                </Field>
              </div>
              <Button loading={savingPw} onClick={() => void updateDevPassword()}>
                Aggiorna Password Sviluppatore
              </Button>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}

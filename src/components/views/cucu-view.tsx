"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Megaphone, Pencil, RefreshCw, UserRound, UserRoundX } from "lucide-react";
import { useSession } from "@/components/session-provider";
import { Badge, Card, EmptyState, SectionHeader, SkeletonList } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Alert, Field, Select } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { fetchProfiles, fetchSpecialAssignments, setSpecialAssignee } from "@/lib/queries";
import type { Profile, SpecialAssignment } from "@/lib/types";
import { canManageEquipe, isDeveloper } from "@/lib/permissions";
import { errorMessage, fullName, relativeTimeIt } from "@/lib/utils";

const CUCU_KEY = "cucu";

export function CucuView() {
  const { supabase, user } = useSession();
  const [items, setItems] = useState<SpecialAssignment[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [assignOpen, setAssignOpen] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const role = user?.profile.role;
  const canManage = canManageEquipe(role) || isDeveloper(role);

  const load = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    try {
      const [special, profs] = await Promise.all([fetchSpecialAssignments(supabase), fetchProfiles(supabase)]);
      setItems(special);
      setProfiles(profs);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    // caricamento differito: evita setState sincrono nel corpo dell'effetto
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  const cucu = useMemo(() => items.find((i) => i.key === CUCU_KEY) ?? null, [items]);
  const responsible = cucu?.profiles ?? null;
  const candidates = useMemo(
    () => profiles.filter((p) => p.role === "seminarista" || p.role === "seminarista_sviluppatore"),
    [profiles],
  );

  async function assign() {
    if (!supabase) return;
    setFormError(null);
    if (!selectedUserId) return setFormError("Seleziona la persona da nominare.");
    setSaving(true);
    try {
      await setSpecialAssignee(supabase, CUCU_KEY, selectedUserId);
      setAssignOpen(false);
      setSelectedUserId("");
      await load();
    } catch (e) {
      setFormError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  async function clearAssignee() {
    if (!supabase) return;
    setError(null);
    setSaving(true);
    try {
      await setSpecialAssignee(supabase, CUCU_KEY, null);
      await load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Cucù"
        subtitle="L'incarico che ogni mattina ricorda compleanni e anniversari delle tre diocesi."
        action={
          <Button size="sm" variant="ghost" icon={<RefreshCw size={14} />} loading={loading} onClick={() => void load()}>
            Aggiorna
          </Button>
        }
      />

      {error && <Alert tone="danger">{error}</Alert>}
      {loading && <SkeletonList rows={2} />}

      {!loading && (
        <>
          <Card className="border-l-4 border-l-oro">
            <div className="flex items-start gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-oro-3/60 text-oro">
                <Megaphone size={22} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[0.68rem] font-bold uppercase tracking-[0.16em] text-oro">Incarico Cucù</p>
                {responsible ? (
                  <>
                    <p className="font-display text-xl font-semibold text-notte">
                      {fullName(responsible)}
                    </p>
                    <p className="text-sm muted">
                      {responsible.diocese}
                      {responsible.course_year ? ` · ${responsible.course_year}` : ""}
                    </p>
                  </>
                ) : (
                  <p className="font-display text-lg font-semibold text-ardesia">Incarico non ancora assegnato</p>
                )}
                <p className="mt-2 text-sm muted">
                  {cucu?.description ??
                    "Ricorda ogni mattina, su WhatsApp, compleanni e anniversari delle tre diocesi."}
                </p>
                {responsible && (
                  <p className="mt-1.5 text-[0.68rem] text-ardesia-2">
                    Nominato in registrazione · aggiornato {relativeTimeIt(cucu?.updated_at ?? null)}
                  </p>
                )}
              </div>
            </div>

            {canManage && (
              <div className="mt-3 flex flex-wrap gap-2 border-t border-avorio-3 pt-3">
                <Button size="sm" variant="ghost" icon={<Pencil size={14} />} onClick={() => setAssignOpen(true)}>
                  {responsible ? "Cambia responsabile" : "Assegna l'incarico"}
                </Button>
                {responsible && (
                  <Button size="sm" variant="ghost" icon={<UserRoundX size={14} />} loading={saving} onClick={() => void clearAssignee()}>
                    Rimuovi incarico
                  </Button>
                )}
              </div>
            )}
          </Card>

          <Card>
            <SectionHeader title="Come funziona" icon={<UserRound size={18} className="text-oro" />} />
            <ul className="space-y-1.5 text-sm muted">
              <li>• Il seminarista sceglie l&apos;incarico «Cucù» al momento della registrazione, insieme alle commissioni.</li>
              <li>• Il suo nome compare qui automaticamente: nessuna password di ruolo, nessun ruolo diverso da seminarista.</li>
              <li>• I messaggi su WhatsApp li invia lui, in autonomia, fuori dall&apos;app.</li>
              <li>• Se l&apos;incaricato cambia, il Rettore può nominarne un altro da questa pagina.</li>
            </ul>
          </Card>

          {!responsible && (
            <EmptyState
              title="Nessun responsabile"
              description="Quando un seminarista si registra scegliendo l'incarico «Cucù», il suo nome apparirà qui."
            />
          )}

          <Card>
            <SectionHeader title="Altri incarichi" subtitle="Incarichi trasversali che non appartengono alle 8 commissioni." />
            <div className="space-y-1.5">
              {items
                .filter((i) => i.key !== CUCU_KEY)
                .map((i) => (
                  <div key={i.key} className="flex items-center justify-between rounded-lg border border-avorio-3 px-3 py-2">
                    <span className="text-sm font-semibold text-notte">{i.label}</span>
                    <Badge tone={i.profiles ? "ok" : "neutral"}>
                      {i.profiles ? fullName(i.profiles) : "vacante"}
                    </Badge>
                  </div>
                ))}
              {items.filter((i) => i.key !== CUCU_KEY).length === 0 && (
                <p className="text-xs muted">Nessun altro incarico configurato.</p>
              )}
            </div>
          </Card>
        </>
      )}

      <Modal
        open={assignOpen}
        onClose={() => setAssignOpen(false)}
        title="Assegna l'incarico Cucù"
        footer={
          <>
            <Button variant="ghost" onClick={() => setAssignOpen(false)}>
              Annulla
            </Button>
            <Button loading={saving} onClick={() => void assign()}>
              Conferma
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {formError && <Alert tone="danger">{formError}</Alert>}
          <Field label="Seminarista" required hint="Solo seminaristi e sviluppatori possono ricevere l'incarico.">
            <Select value={selectedUserId} onChange={(e) => setSelectedUserId(e.target.value)}>
              <option value="">Seleziona…</option>
              {candidates.map((p) => (
                <option key={p.id} value={p.id}>
                  {fullName(p)} — {p.diocese}
                </option>
              ))}
            </Select>
          </Field>
          {candidates.length === 0 && (
            <Alert tone="warn">{"Non ci sono seminaristi registrati: l'incarico si assegna quando qualcuno si registra."}</Alert>
          )}
        </div>
      </Modal>
    </div>
  );
}

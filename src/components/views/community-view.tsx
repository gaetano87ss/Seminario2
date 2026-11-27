"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Mail, Phone, Search, Trash2, UserRound, Users } from "lucide-react";
import { useSession } from "@/components/session-provider";
import { Badge, EmptyState, SectionHeader, SkeletonList } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Alert, TextInput, Tabs } from "@/components/ui/form";
import { fetchCommissionMembers, fetchCommissions, fetchProfiles } from "@/lib/queries";
import type { Commission, CommissionLevel, Profile, UserRole } from "@/lib/types";
import { COURSE_YEARS, LEVEL_LABELS, ROLE_LABELS } from "@/lib/constants";
import { canDeleteUsers } from "@/lib/permissions";
import { errorMessage, fullName, initials, rpcError, truncate } from "@/lib/utils";

type MemberRow = { commission_id: string; user_id: string; level: CommissionLevel };

type TabKey = "seminaristi" | "istituzioni" | "tutti";

export function CommunityView() {
  const { supabase, user } = useSession();
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [commissions, setCommissions] = useState<Commission[]>([]);
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<TabKey>("seminaristi");
  const [selected, setSelected] = useState<Profile | null>(null);
  const [toDelete, setToDelete] = useState<Profile | null>(null);
  const [confirmName, setConfirmName] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const isRector = canDeleteUsers(user?.profile.role);

  const load = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    try {
      const [profs, comms, mems] = await Promise.all([
        fetchProfiles(supabase),
        fetchCommissions(supabase),
        fetchCommissionMembers(supabase),
      ]);
      setProfiles(profs);
      setCommissions(comms);
      setMembers(mems.map((m) => ({ commission_id: m.commission_id, user_id: m.user_id, level: m.level })));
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

  const commissionsOf = (userId: string) =>
    members
      .filter((m) => m.user_id === userId)
      .map((m) => ({
        level: m.level,
        name: commissions.find((c) => c.id === m.commission_id)?.name ?? "Commissione",
      }));

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return profiles
      .filter((p) => {
        if (tab === "seminaristi") return p.role === "seminarista" || p.role === "seminarista_sviluppatore";
        if (tab === "istituzioni") return p.role !== "seminarista" && p.role !== "seminarista_sviluppatore";
        return true;
      })
      .filter((p) => {
        if (!q) return true;
        const hay = `${p.first_name} ${p.last_name} ${p.diocese} ${p.course_year ?? ""} ${ROLE_LABELS[p.role]} ${p.email}`.toLowerCase();
        return hay.includes(q);
      });
  }, [profiles, query, tab]);

  const byYear = useMemo(() => {
    const groups = new Map<string, Profile[]>();
    for (const p of filtered) {
      const key = p.course_year ?? ROLE_LABELS[p.role];
      const arr = groups.get(key) ?? [];
      arr.push(p);
      groups.set(key, arr);
    }
    const order = [...COURSE_YEARS, ...Object.values(ROLE_LABELS).filter((r) => !["Seminarista", "Seminarista e Sviluppatore"].includes(r))];
    return [...groups.entries()].sort((a, b) => {
      const ia = order.indexOf(a[0]);
      const ib = order.indexOf(b[0]);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });
  }, [filtered]);

  async function deleteUser() {
    if (!supabase || !toDelete) return;
    setDeleteError(null);
    if (confirmName.trim().toLowerCase() !== fullName(toDelete).toLowerCase()) {
      setDeleteError("Scrivi esattamente il nome e cognome dell'utente per confermare.");
      return;
    }
    setDeleting(true);
    try {
      const { error: err } = await supabase.rpc("elimina_utente", { p_user_id: toDelete.id });
      if (err) throw new Error(rpcError(err));
      setToDelete(null);
      setSelected(null);
      setConfirmName("");
      await load();
    } catch (e) {
      setDeleteError(errorMessage(e));
    } finally {
      setDeleting(false);
    }
  }

  const selectedCommissions = selected ? commissionsOf(selected.id) : [];

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Anagrafica e comunità"
        subtitle="Seminaristi per anno di formazione, équipe formativa e servizi."
        icon={<Users size={18} className="text-oro" />}
      />

      {error && <Alert tone="danger">{error}</Alert>}

      <div className="space-y-3">
        <div className="relative">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ardesia-2" />
          <TextInput
            className="pl-9"
            placeholder="Cerca per nome, diocesi, anno…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Cerca persone"
          />
        </div>
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { value: "seminaristi", label: "Seminaristi", count: profiles.filter((p) => p.role.startsWith("seminarista")).length },
            { value: "istituzioni", label: "Vescovo, Rettore, Formatori, Padri Spirituali" },
            { value: "tutti", label: "Tutti", count: profiles.length },
          ]}
        />
      </div>

      {loading && <SkeletonList rows={4} />}

      {!loading && filtered.length === 0 && (
        <EmptyState title="Nessun risultato" description="Prova a modificare i criteri di ricerca o la scheda selezionata." />
      )}

      <div className="space-y-4">
        {byYear.map(([year, list]) => (
          <div key={year}>
            <p className="mb-2 text-[0.65rem] font-bold uppercase tracking-wider text-oro">
              {year} <span className="text-ardesia-2">· {list.length}</span>
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {list.map((p) => (
                <button
                  key={p.id}
                  onClick={() => setSelected(p)}
                  className="flex items-center gap-3 rounded-xl border border-avorio-3 bg-[#fffdf8] px-3 py-2.5 text-left transition hover:bg-avorio-2/60"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-notte text-[0.7rem] font-bold text-white">
                    {initials(p.first_name, p.last_name)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-notte">{fullName(p)}</p>
                    <p className="truncate text-[0.7rem] muted">
                      {ROLE_LABELS[p.role]} · {p.diocese}
                      {p.course_year ? ` · ${p.course_year}` : ""}
                    </p>
                  </div>
                  {p.id === user?.profile.id && <Badge tone="amaranto">Tu</Badge>}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Scheda profilo */}
      <Modal
        open={!!selected}
        onClose={() => setSelected(null)}
        title={selected ? fullName(selected) : ""}
        description={selected ? `${ROLE_LABELS[selected.role]} · ${selected.diocese}` : undefined}
        footer={
          <>
            <Button variant="ghost" onClick={() => setSelected(null)}>
              Chiudi
            </Button>
            {isRector && selected && selected.id !== user?.profile.id && (
              <Button
                variant="danger"
                icon={<Trash2 size={15} />}
                onClick={() => {
                  setConfirmName("");
                  setDeleteError(null);
                  setToDelete(selected);
                }}
              >
                Elimina utente
              </Button>
            )}
          </>
        }
      >
        {selected && (
          <div className="space-y-3 text-sm">
            <div className="grid gap-2 sm:grid-cols-2">
              <InfoRow label="Ruolo" value={ROLE_LABELS[selected.role]} />
              <InfoRow label="Anno / appartenenza" value={selected.course_year ?? "—"} />
              <InfoRow label="Diocesi" value={selected.diocese} />
              <InfoRow label="Stato" value={selected.is_active ? "Attivo" : "Non attivo"} />
            </div>

            <div className="rounded-lg bg-avorio-2 px-3 py-2">
              <p className="text-[0.6rem] font-bold uppercase tracking-wider text-ardesia">Commissioni</p>
              {selectedCommissions.length === 0 ? (
                <p className="text-sm muted">Nessuna commissione.</p>
              ) : (
                <ul className="mt-1 space-y-1">
                  {selectedCommissions.map((c) => (
                    <li key={c.name} className="flex items-center justify-between text-sm">
                      <span className="text-notte">{c.name}</span>
                      <Badge tone={c.level === "responsabile" ? "amaranto" : "neutral"}>{LEVEL_LABELS[c.level]}</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="space-y-1.5">
              <p className="flex items-center gap-2 text-sm">
                <Mail size={14} className="text-ardesia" />
                <a href={`mailto:${selected.email}`} className="break-all text-notte underline-offset-2 hover:underline">
                  {selected.email}
                </a>
              </p>
              {selected.phone && (
                <p className="flex items-center gap-2 text-sm">
                  <Phone size={14} className="text-ardesia" />
                  <a href={`tel:${selected.phone}`} className="text-notte underline-offset-2 hover:underline">
                    {selected.phone}
                  </a>
                </p>
              )}
              {!selected.phone && <p className="text-xs muted">Telefono non indicato nel profilo.</p>}
            </div>

            {!isRector && (
              <p className="flex items-center gap-1.5 text-[0.7rem] text-ardesia-2">
                <UserRound size={12} /> Solo il Rettore può eliminare un utente dal sistema.
              </p>
            )}
          </div>
        )}
      </Modal>

      {/* Conferma eliminazione (solo Rettore) */}
      <Modal
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        title="Eliminare definitivamente l'utente?"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setToDelete(null)}>
              Annulla
            </Button>
            <Button variant="danger" loading={deleting} onClick={() => void deleteUser()}>
              Elimina utente
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {deleteError && <Alert tone="danger">{deleteError}</Alert>}
          <p className="text-sm">
            Stai per eliminare <strong>{fullName(toDelete)}</strong>. Verranno rimossi account, appartenenze alle
            commissioni, incarichi assegnati e dati collegati. L&apos;operazione <strong>non è reversibile</strong>.
          </p>
          <div>
            <label className="label" htmlFor="confirmName">
              Per confermare scrivi «{fullName(toDelete)}»
            </label>
            <TextInput id="confirmName" value={confirmName} onChange={(e) => setConfirmName(e.target.value)} placeholder={fullName(toDelete)} />
          </div>
          <p className="text-[0.7rem] muted">
            Riservato al Rettore: il blocco è applicato anche sul database (funzione `elimina_utente` e policy RLS).
          </p>
          <p className="sr-only">{truncate(fullName(toDelete), 40)}</p>
        </div>
      </Modal>
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-avorio-3 px-3 py-2">
      <p className="text-[0.6rem] font-bold uppercase tracking-wider text-ardesia">{label}</p>
      <p className="text-sm text-notte">{value}</p>
    </div>
  );
}

export type { UserRole };

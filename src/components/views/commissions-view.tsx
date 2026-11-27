"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, CheckCircle2, ClipboardList, Clock, Pencil, Plus, Trash2, UserMinus, UserPlus, Users } from "lucide-react";
import { useSession } from "@/components/session-provider";
import { Badge, Card, EmptyState, SectionHeader, SkeletonList } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Alert, Field, Select, Tabs, TextArea, TextInput } from "@/components/ui/form";
import { fetchAssignments, fetchCommissionMembers, fetchCommissions, fetchProfiles } from "@/lib/queries";
import type { Assignment, AssignmentStatus, Commission, CommissionLevel, Profile } from "@/lib/types";
import { ASSIGNMENT_STATUS_LABELS, LEVEL_LABELS } from "@/lib/constants";
import { canManageCommission } from "@/lib/permissions";
import { CommissionDocumentsPanel } from "@/components/views/commission-documents-panel";
import { errorMessage, formatDateIt, fullName, initials, todayISO, truncate } from "@/lib/utils";

type MemberRow = {
  id: string;
  commission_id: string;
  user_id: string;
  level: CommissionLevel;
  created_at: string;
  profiles: Profile | null;
};

interface AssignmentForm {
  id?: string;
  title: string;
  description: string;
  assignee_id: string;
  due_date: string;
  status: AssignmentStatus;
}

export function CommissionsView() {
  const { supabase, user, reload: reloadSession } = useSession();
  const [commissions, setCommissions] = useState<Commission[]>([]);
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [activeSlug, setActiveSlug] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [newMember, setNewMember] = useState<{ user_id: string; level: CommissionLevel }>({ user_id: "", level: "membro" });
  const [assignmentForm, setAssignmentForm] = useState<AssignmentForm | null>(null);
  const [toDeleteAssignment, setToDeleteAssignment] = useState<Assignment | null>(null);
  const [toRemoveMember, setToRemoveMember] = useState<MemberRow | null>(null);
  const [joining, setJoining] = useState(false);

  const role = user?.profile.role;
  const myCommissions = user?.commissions ?? [];

  const load = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    try {
      const [comms, mems, assigns, profs] = await Promise.all([
        fetchCommissions(supabase),
        fetchCommissionMembers(supabase),
        fetchAssignments(supabase),
        fetchProfiles(supabase),
      ]);
      setCommissions(comms);
      setMembers(mems);
      setAssignments(assigns);
      setProfiles(profs);
      setActiveSlug((prev) => {
        if (prev && comms.some((c) => c.slug === prev)) return prev;
        const mine = comms.find((c) => myCommissions.some((m) => m.slug === c.slug));
        return mine?.slug ?? comms[0]?.slug ?? "";
      });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supabase]);

  useEffect(() => {
    // caricamento differito: evita setState sincrono nel corpo dell'effetto
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  const active = useMemo(() => commissions.find((c) => c.slug === activeSlug) ?? null, [commissions, activeSlug]);
  const activeMembers = useMemo(
    () => members.filter((m) => m.commission_id === active?.id),
    [members, active],
  );
  const activeAssignments = useMemo(
    () => assignments.filter((a) => a.commission_id === active?.id),
    [assignments, active],
  );

  const canManage = active ? canManageCommission(role, myCommissions, active.slug) : false;
  const isMemberOfActive = !!active && myCommissions.some((m) => m.slug === active.slug);
  const myAssignment = assignments.filter((a) => a.assignee_id === user?.profile.id);

  async function addMember() {
    if (!supabase || !active) return;
    setFormError(null);
    if (!newMember.user_id) return setFormError("Seleziona una persona.");
    if (activeMembers.some((m) => m.user_id === newMember.user_id)) return setFormError("La persona è già nella commissione.");
    setSaving(true);
    try {
      const { error: err } = await supabase
        .from("commission_members")
        .insert({ commission_id: active.id, user_id: newMember.user_id, level: newMember.level });
      if (err) throw err;
      setAddMemberOpen(false);
      setNewMember({ user_id: "", level: "membro" });
      await load();
    } catch (e) {
      setFormError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  async function updateMemberLevel(row: MemberRow, level: CommissionLevel) {
    if (!supabase) return;
    setError(null);
    try {
      const { error: err } = await supabase.from("commission_members").update({ level }).eq("id", row.id);
      if (err) throw err;
      await load();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  /** Iscrizione autonoma dell'utente alla commissione aperta (livello "membro"). */
  async function joinActive() {
    if (!supabase || !active || !user) return;
    setError(null);
    setJoining(true);
    try {
      const { error: err } = await supabase
        .from("commission_members")
        .insert({ commission_id: active.id, user_id: user.profile.id, level: "membro" });
      if (err) throw err;
      await reloadSession();
      await load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setJoining(false);
    }
  }

  /** Uscita autonoma dell'utente dalla commissione aperta. */
  async function leaveActive() {
    if (!supabase || !active || !user) return;
    setError(null);
    setJoining(true);
    try {
      const { error: err } = await supabase
        .from("commission_members")
        .delete()
        .eq("commission_id", active.id)
        .eq("user_id", user.profile.id);
      if (err) throw err;
      await reloadSession();
      await load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setJoining(false);
    }
  }

  async function removeMember() {
    if (!supabase || !toRemoveMember) return;
    setSaving(true);
    try {
      const { error: err } = await supabase.from("commission_members").delete().eq("id", toRemoveMember.id);
      if (err) throw err;
      setToRemoveMember(null);
      await load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  async function saveAssignment() {
    if (!supabase || !user || !active || !assignmentForm) return;
    setFormError(null);
    if (assignmentForm.title.trim().length < 3) return setFormError("Indica il titolo dell'incarico.");
    setSaving(true);
    try {
      const payload = {
        title: assignmentForm.title.trim(),
        description: assignmentForm.description.trim() || null,
        assignee_id: assignmentForm.assignee_id || null,
        due_date: assignmentForm.due_date || null,
        status: assignmentForm.status,
        commission_id: active.id,
      };
      const { error: err } = assignmentForm.id
        ? await supabase.from("assignments").update(payload).eq("id", assignmentForm.id)
        : await supabase.from("assignments").insert({ ...payload, created_by: user.profile.id });
      if (err) throw err;
      setAssignmentForm(null);
      await load();
    } catch (e) {
      setFormError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  async function cycleStatus(a: Assignment) {
    if (!supabase) return;
    const next: AssignmentStatus = a.status === "da_fare" ? "in_corso" : a.status === "in_corso" ? "completato" : "da_fare";
    setError(null);
    try {
      const { error: err } = await supabase.from("assignments").update({ status: next }).eq("id", a.id);
      if (err) throw err;
      await load();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  async function removeAssignment() {
    if (!supabase || !toDeleteAssignment) return;
    setSaving(true);
    try {
      const { error: err } = await supabase.from("assignments").delete().eq("id", toDeleteAssignment.id);
      if (err) throw err;
      setToDeleteAssignment(null);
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
        title="Commissioni e incarichi"
        subtitle="Le 8 commissioni ufficiali con membri, responsabili e incarichi assegnati."
      />

      {error && <Alert tone="danger">{error}</Alert>}
      {loading && <SkeletonList rows={3} />}

      {!loading && (
        <>
          <Tabs
            value={activeSlug}
            onChange={setActiveSlug}
            tabs={commissions.map((c) => ({
              value: c.slug,
              label: c.name,
              count: members.filter((m) => m.commission_id === c.id).length,
            }))}
          />

          {!active && <EmptyState title="Nessuna commissione disponibile" description="Verifica che lo schema SQL sia stato eseguito." />}

          {active && (
            <>
              <Card>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="font-display text-xl font-semibold text-notte">{active.name}</h2>
                    <p className="mt-0.5 text-sm muted">{active.description}</p>
                  </div>
                  <div className="flex shrink-0 flex-wrap justify-end gap-1.5">
                    {canManage && (
                      <Button
                        size="sm"
                        variant="ghost"
                        icon={<UserPlus size={14} />}
                        onClick={() => {
                          setFormError(null);
                          setAddMemberOpen(true);
                        }}
                      >
                        Aggiungi
                      </Button>
                    )}
                    {isMemberOfActive ? (
                      <Button size="sm" variant="ghost" loading={joining} onClick={() => void leaveActive()}>
                        Esci
                      </Button>
                    ) : (
                      <Button size="sm" loading={joining} onClick={() => void joinActive()}>
                        Iscrivimi
                      </Button>
                    )}
                  </div>
                </div>

                <div className="mt-4">
                  <p className="mb-2 flex items-center gap-1.5 text-[0.65rem] font-bold uppercase tracking-wider text-oro">
                    <Users size={13} /> Membri ({activeMembers.length})
                  </p>
                  {activeMembers.length === 0 && <p className="text-sm muted">Nessun membro ancora registrato.</p>}
                  <div className="grid gap-1.5 sm:grid-cols-2">
                    {activeMembers
                      .sort((a, b) => (a.level === b.level ? 0 : a.level === "responsabile" ? -1 : 1))
                      .map((m) => (
                        <div key={m.id} className="flex items-center gap-2 rounded-lg border border-avorio-3 px-2.5 py-2">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-avorio-2 text-[0.65rem] font-bold text-notte">
                            {initials(m.profiles?.first_name, m.profiles?.last_name)}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-notte">{fullName(m.profiles)}</p>
                            <p className="truncate text-[0.7rem] muted">
                              {m.profiles?.course_year ?? m.profiles?.diocese ?? ""}
                            </p>
                          </div>
                          {canManage ? (
                            <Select
                              value={m.level}
                              onChange={(e) => void updateMemberLevel(m, e.target.value as CommissionLevel)}
                              className="!w-auto !py-1 !text-[0.7rem]"
                              aria-label={`Livello di ${fullName(m.profiles)}`}
                            >
                              <option value="membro">Membro</option>
                              <option value="responsabile">Responsabile</option>
                            </Select>
                          ) : (
                            <Badge tone={m.level === "responsabile" ? "amaranto" : "neutral"}>{LEVEL_LABELS[m.level]}</Badge>
                          )}
                          {canManage && (
                            <button
                              className="rounded-md p-1 text-danger hover:bg-[#f9e3e1]"
                              onClick={() => setToRemoveMember(m)}
                              aria-label={`Rimuovi ${fullName(m.profiles)} dalla commissione`}
                            >
                              <UserMinus size={14} />
                            </button>
                          )}
                        </div>
                      ))}
                  </div>
                </div>
              </Card>

              <CommissionDocumentsPanel
                commissions={commissions}
                activeSlug={activeSlug}
                canManageActive={canManage}
              />

              <Card>
                <SectionHeader
                  title="Incarichi"
                  icon={<ClipboardList size={18} className="text-oro" />}
                  action={
                    canManage ? (
                      <Button
                        size="sm"
                        icon={<Plus size={14} />}
                        onClick={() => {
                          setAssignmentForm({ title: "", description: "", assignee_id: "", due_date: "", status: "da_fare" });
                          setFormError(null);
                        }}
                      >
                        Nuovo
                      </Button>
                    ) : undefined
                  }
                />
                {activeAssignments.length === 0 && (
                  <EmptyState
                    title="Nessun incarico"
                    description={canManage ? "Assegna il primo incarico con il pulsante «Nuovo»." : "Gli incarichi saranno pubblicati dai responsabili della commissione."}
                  />
                )}
                <div className="space-y-2">
                  {activeAssignments.map((a) => (
                    <div key={a.id} className="rounded-lg border border-avorio-3 px-3 py-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-notte">{a.title}</p>
                          {a.description && <p className="text-xs muted">{truncate(a.description, 140)}</p>}
                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.7rem] muted">
                            {a.assignee && <span>Assegnato a {fullName(a.assignee)}</span>}
                            {a.due_date && (
                              <span className="flex items-center gap-1">
                                <Clock size={10} /> {formatDateIt(a.due_date)}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            onClick={() => void cycleStatus(a)}
                            title="Cambia stato"
                            className="rounded-md p-1 hover:bg-avorio-2"
                            aria-label="Cambia stato incarico"
                          >
                            <Badge
                              tone={a.status === "completato" ? "ok" : a.status === "in_corso" ? "warn" : "neutral"}
                            >
                              {a.status === "completato" ? <CheckCircle2 size={10} /> : null}
                              {ASSIGNMENT_STATUS_LABELS[a.status]}
                            </Badge>
                          </button>
                          {canManage && (
                            <>
                              <button
                                className="rounded-md p-1 text-ardesia hover:bg-avorio-2"
                                aria-label="Modifica incarico"
                                onClick={() => {
                                  setAssignmentForm({
                                    id: a.id,
                                    title: a.title,
                                    description: a.description ?? "",
                                    assignee_id: a.assignee_id ?? "",
                                    due_date: a.due_date ?? "",
                                    status: a.status,
                                  });
                                  setFormError(null);
                                }}
                              >
                                <Pencil size={13} />
                              </button>
                              <button
                                className="rounded-md p-1 text-danger hover:bg-[#f9e3e1]"
                                aria-label="Elimina incarico"
                                onClick={() => setToDeleteAssignment(a)}
                              >
                                <Trash2 size={13} />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            </>
          )}

          <Card>
            <SectionHeader title="I tuoi incarichi" icon={<Check size={18} className="text-oro" />} />
            {myAssignment.length === 0 && <p className="text-sm muted">Nessun incarico assegnato direttamente a te.</p>}
            <div className="space-y-1.5">
              {myAssignment.map((a) => (
                <div key={a.id} className="flex items-center justify-between gap-2 rounded-lg border border-avorio-3 px-3 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-notte">{a.title}</p>
                    <p className="text-[0.7rem] muted">
                      {a.commission?.name ?? "Comunità"}
                      {a.due_date ? ` · entro il ${formatDateIt(a.due_date)}` : ""}
                    </p>
                  </div>
                  <Badge tone={a.status === "completato" ? "ok" : a.status === "in_corso" ? "warn" : "neutral"}>
                    {ASSIGNMENT_STATUS_LABELS[a.status]}
                  </Badge>
                </div>
              ))}
            </div>
          </Card>
        </>
      )}

      {/* Aggiungi membro */}
      <Modal
        open={addMemberOpen}
        onClose={() => setAddMemberOpen(false)}
        title={`Aggiungi a ${active?.name ?? ""}`}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setAddMemberOpen(false)}>
              Annulla
            </Button>
            <Button loading={saving} onClick={() => void addMember()}>
              Aggiungi
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {formError && <Alert tone="danger">{formError}</Alert>}
          <Field label="Persona" required>
            <Select value={newMember.user_id} onChange={(e) => setNewMember({ ...newMember, user_id: e.target.value })}>
              <option value="">Seleziona…</option>
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {fullName(p)} · {p.course_year ?? p.diocese}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Qualifica">
            <Select value={newMember.level} onChange={(e) => setNewMember({ ...newMember, level: e.target.value as CommissionLevel })}>
              <option value="membro">Membro</option>
              <option value="responsabile">Responsabile</option>
            </Select>
          </Field>
        </div>
      </Modal>

      {/* Incarico */}
      <Modal
        open={!!assignmentForm}
        onClose={() => setAssignmentForm(null)}
        title={assignmentForm?.id ? "Modifica incarico" : "Nuovo incarico"}
        description={active?.name}
        footer={
          <>
            <Button variant="ghost" onClick={() => setAssignmentForm(null)}>
              Annulla
            </Button>
            <Button loading={saving} onClick={() => void saveAssignment()}>
              Salva
            </Button>
          </>
        }
      >
        {assignmentForm && (
          <div className="space-y-3">
            {formError && <Alert tone="danger">{formError}</Alert>}
            <Field label="Titolo" required>
              <TextInput value={assignmentForm.title} onChange={(e) => setAssignmentForm({ ...assignmentForm, title: e.target.value })} />
            </Field>
            <Field label="Descrizione">
              <TextArea rows={3} value={assignmentForm.description} onChange={(e) => setAssignmentForm({ ...assignmentForm, description: e.target.value })} />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Assegnato a">
                <Select value={assignmentForm.assignee_id} onChange={(e) => setAssignmentForm({ ...assignmentForm, assignee_id: e.target.value })}>
                  <option value="">Nessuno</option>
                  {activeMembers.map((m) => (
                    <option key={m.user_id} value={m.user_id}>
                      {fullName(m.profiles)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Scadenza">
                <TextInput
                  type="date"
                  min={todayISO()}
                  value={assignmentForm.due_date}
                  onChange={(e) => setAssignmentForm({ ...assignmentForm, due_date: e.target.value })}
                />
              </Field>
            </div>
            <Field label="Stato">
              <Select value={assignmentForm.status} onChange={(e) => setAssignmentForm({ ...assignmentForm, status: e.target.value as AssignmentStatus })}>
                {Object.entries(ASSIGNMENT_STATUS_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        )}
      </Modal>

      <Modal
        open={!!toRemoveMember}
        onClose={() => setToRemoveMember(null)}
        title="Rimuovere dalla commissione?"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setToRemoveMember(null)}>
              Annulla
            </Button>
            <Button variant="danger" loading={saving} onClick={() => void removeMember()}>
              Rimuovi
            </Button>
          </>
        }
      >
        <p className="text-sm">
          <strong>{fullName(toRemoveMember?.profiles)}</strong> non farà più parte della commissione {active?.name}.
        </p>
      </Modal>

      <Modal
        open={!!toDeleteAssignment}
        onClose={() => setToDeleteAssignment(null)}
        title="Eliminare l'incarico?"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setToDeleteAssignment(null)}>
              Annulla
            </Button>
            <Button variant="danger" loading={saving} onClick={() => void removeAssignment()}>
              Elimina
            </Button>
          </>
        }
      >
        <p className="text-sm">
          L&apos;incarico <strong>{truncate(toDeleteAssignment?.title ?? "", 80)}</strong> verrà rimosso.
        </p>
      </Modal>
    </div>
  );
}

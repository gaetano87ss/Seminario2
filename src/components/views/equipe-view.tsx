"use client";

import { useCallback, useEffect, useState } from "react";
import { CalendarClock, MapPin, Pencil, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { useSession } from "@/components/session-provider";
import { Badge, Card, EmptyState, SectionHeader, SkeletonList } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Alert, Field, Select, TextArea, TextInput } from "@/components/ui/form";
import { fetchEquipeMeetings } from "@/lib/queries";
import type { EquipeMeeting, EquipeStatus } from "@/lib/types";
import { EQUIPE_STATUS_LABELS, ROLE_LABELS } from "@/lib/constants";
import { canManageEquipe } from "@/lib/permissions";
import { errorMessage, formatDateIt, formatTime, todayISO, truncate } from "@/lib/utils";

interface FormState {
  id?: string;
  title: string;
  meeting_date: string;
  start_time: string;
  end_time: string;
  place: string;
  agenda: string;
  notes: string;
  status: EquipeStatus;
}

function emptyForm(): FormState {
  return {
    title: "",
    meeting_date: todayISO(),
    start_time: "09:00",
    end_time: "",
    place: "Sala del Consiglio",
    agenda: "",
    notes: "",
    status: "programmata",
  };
}

const STATUS_TONE: Record<EquipeStatus, "ok" | "warn" | "danger" | "notte" | "neutral"> = {
  programmata: "notte",
  confermata: "ok",
  rinviata: "warn",
  conclusa: "neutral",
  annullata: "danger",
};

export function EquipeView() {
  const { supabase, user } = useSession();
  const [items, setItems] = useState<EquipeMeeting[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm());
  const [toDelete, setToDelete] = useState<EquipeMeeting | null>(null);

  const canManage = canManageEquipe(user?.profile.role);
  const today = todayISO();

  const load = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    try {
      setItems(await fetchEquipeMeetings(supabase));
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

  async function save() {
    if (!supabase || !user) return;
    setFormError(null);
    if (form.title.trim().length < 3) return setFormError("Indica un titolo per la riunione.");
    if (!form.meeting_date) return setFormError("Indica la data della riunione.");
    if (!form.start_time) return setFormError("Indica l'orario di inizio.");
    if (form.end_time && form.end_time <= form.start_time) return setFormError("L'orario di fine deve essere successivo all'inizio.");
    if (!form.place.trim()) return setFormError("Indica il luogo della riunione.");

    setSaving(true);
    try {
      const payload = {
        title: form.title.trim(),
        meeting_date: form.meeting_date,
        start_time: form.start_time,
        end_time: form.end_time || null,
        place: form.place.trim(),
        agenda: form.agenda.trim() || null,
        notes: form.notes.trim() || null,
        status: form.status,
      };
      if (form.id) {
        const { error: err } = await supabase.from("equipe_formativa").update(payload).eq("id", form.id);
        if (err) throw err;
      } else {
        const { error: err } = await supabase
          .from("equipe_formativa")
          .insert({ ...payload, created_by: user.profile.id });
        if (err) throw err;
      }
      setOpen(false);
      setForm(emptyForm());
      await load();
    } catch (e) {
      setFormError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!supabase || !toDelete) return;
    setSaving(true);
    try {
      const { error: err } = await supabase.from("equipe_formativa").delete().eq("id", toDelete.id);
      if (err) throw err;
      setToDelete(null);
      await load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  const upcoming = items.filter((i) => i.meeting_date >= today && i.status !== "annullata").sort((a, b) => a.meeting_date.localeCompare(b.meeting_date));
  const past = items.filter((i) => !upcoming.includes(i));

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-notte/15 bg-notte/[0.04] px-3.5 py-2.5">
        <p className="flex items-center gap-2 text-xs font-semibold text-notte">
          <ShieldCheck size={14} /> Sezione riservata — Vescovo, Rettore, Padri Spirituali e Formatori
        </p>
        <p className="mt-1 text-[0.7rem] muted">
          Non visibile ai seminaristi. Rettore e Vescovo possono indire e modificare le riunioni; tutti i membri
          dell&apos;équipe le consultano.
        </p>
      </div>

      <SectionHeader
        title="Riunioni Équipe Formativa"
        subtitle="Convocazioni, ordine del giorno e note."
        action={
          canManage ? (
            <Button
              size="sm"
              icon={<Plus size={15} />}
              onClick={() => {
                setForm(emptyForm());
                setFormError(null);
                setOpen(true);
              }}
            >
              Indici riunione
            </Button>
          ) : undefined
        }
      />

      {error && <Alert tone="danger">{error}</Alert>}
      {loading && <SkeletonList rows={3} />}

      {!loading && items.length === 0 && (
        <EmptyState
          title="Nessuna riunione registrata"
          description={canManage ? "Indici la prima riunione con il pulsante in alto." : "Il Rettore o il Vescovo indiciranno le riunioni."}
          icon={<CalendarClock size={22} />}
        />
      )}

      {upcoming.length > 0 && (
        <div className="space-y-3">
          <p className="text-[0.7rem] font-bold uppercase tracking-wider text-oro">In programma</p>
          {upcoming.map((m) => (
            <MeetingCard key={m.id} meeting={m} canManage={canManage} onEdit={() => {
              setForm({
                id: m.id,
                title: m.title,
                meeting_date: m.meeting_date,
                start_time: formatTime(m.start_time),
                end_time: formatTime(m.end_time),
                place: m.place,
                agenda: m.agenda ?? "",
                notes: m.notes ?? "",
                status: m.status,
              });
              setFormError(null);
              setOpen(true);
            }} onDelete={() => setToDelete(m)} />
          ))}
        </div>
      )}

      {past.length > 0 && (
        <div className="space-y-3">
          <p className="text-[0.7rem] font-bold uppercase tracking-wider text-ardesia">Storico</p>
          {past.map((m) => (
            <MeetingCard key={m.id} meeting={m} canManage={canManage} muted onEdit={() => {
              setForm({
                id: m.id,
                title: m.title,
                meeting_date: m.meeting_date,
                start_time: formatTime(m.start_time),
                end_time: formatTime(m.end_time),
                place: m.place,
                agenda: m.agenda ?? "",
                notes: m.notes ?? "",
                status: m.status,
              });
              setFormError(null);
              setOpen(true);
            }} onDelete={() => setToDelete(m)} />
          ))}
        </div>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={form.id ? "Modifica riunione" : "Indici una riunione"}
        description="Data, ora, luogo, ordine del giorno e note di convocazione."
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Annulla
            </Button>
            <Button loading={saving} onClick={() => void save()}>
              {form.id ? "Salva modifiche" : "Indici riunione"}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {formError && <Alert tone="danger">{formError}</Alert>}
          <Field label="Titolo" required>
            <TextInput value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Riunione Équipe Formativa" />
          </Field>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Data" required>
              <TextInput type="date" value={form.meeting_date} onChange={(e) => setForm({ ...form, meeting_date: e.target.value })} />
            </Field>
            <Field label="Inizio" required>
              <TextInput type="time" value={form.start_time} onChange={(e) => setForm({ ...form, start_time: e.target.value })} />
            </Field>
            <Field label="Fine">
              <TextInput type="time" value={form.end_time} onChange={(e) => setForm({ ...form, end_time: e.target.value })} />
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Luogo" required>
              <TextInput value={form.place} onChange={(e) => setForm({ ...form, place: e.target.value })} />
            </Field>
            <Field label="Stato">
              <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as EquipeStatus })}>
                {Object.entries(EQUIPE_STATUS_LABELS).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Ordine del giorno">
            <TextArea rows={5} value={form.agenda} onChange={(e) => setForm({ ...form, agenda: e.target.value })} placeholder="1. …&#10;2. …" />
          </Field>
          <Field label="Note di convocazione">
            <TextArea rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </Field>
        </div>
      </Modal>

      <Modal
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        title="Eliminare la riunione?"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setToDelete(null)}>
              Annulla
            </Button>
            <Button variant="danger" loading={saving} onClick={() => void remove()}>
              Elimina
            </Button>
          </>
        }
      >
        <p className="text-sm">
          La convocazione <strong>{truncate(toDelete?.title ?? "", 80)}</strong> verrà rimossa per tutti i membri
          dell&apos;Équipe Formativa.
        </p>
      </Modal>
    </div>
  );
}

function MeetingCard({
  meeting,
  canManage,
  onEdit,
  onDelete,
  muted = false,
}: {
  meeting: EquipeMeeting;
  canManage: boolean;
  onEdit: () => void;
  onDelete: () => void;
  muted?: boolean;
}) {
  return (
    <Card className={muted ? "opacity-80" : undefined}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone={STATUS_TONE[meeting.status]}>{EQUIPE_STATUS_LABELS[meeting.status]}</Badge>
            <span className="text-xs font-semibold text-notte">{formatDateIt(meeting.meeting_date, { withWeekday: true })}</span>
          </div>
          <h3 className="mt-1.5 font-display text-lg font-semibold leading-snug text-notte">{meeting.title}</h3>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs muted">
            <span className="flex items-center gap-1">
              <CalendarClock size={12} /> {formatTime(meeting.start_time)}
              {meeting.end_time ? `–${formatTime(meeting.end_time)}` : ""}
            </span>
            <span className="flex items-center gap-1">
              <MapPin size={12} /> {meeting.place}
            </span>
            {meeting.author && (
              <span>
                {meeting.author.first_name} {meeting.author.last_name} · {ROLE_LABELS[meeting.author.role]}
              </span>
            )}
          </p>
          {meeting.agenda && (
            <div className="mt-2 rounded-lg bg-avorio-2 px-3 py-2">
              <p className="text-[0.6rem] font-bold uppercase tracking-wider text-ardesia">Ordine del giorno</p>
              <p className="whitespace-pre-line text-sm text-notte/85">{meeting.agenda}</p>
            </div>
          )}
          {meeting.notes && (
            <p className="mt-2 whitespace-pre-line text-xs muted">
              <strong>Note:</strong> {meeting.notes}
            </p>
          )}
        </div>
      </div>
      {canManage && (
        <div className="mt-3 flex gap-1.5 border-t border-avorio-3 pt-3">
          <Button size="sm" variant="ghost" icon={<Pencil size={13} />} onClick={onEdit}>
            Modifica
          </Button>
          <Button size="sm" variant="ghost" icon={<Trash2 size={13} />} onClick={onDelete}>
            Elimina
          </Button>
        </div>
      )}
    </Card>
  );
}

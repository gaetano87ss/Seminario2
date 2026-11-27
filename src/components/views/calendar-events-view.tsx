"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Clock, MapPin, Pencil, Plus, Trash2 } from "lucide-react";
import { useSession } from "@/components/session-provider";
import { Badge, Card, EmptyState, SectionHeader, SkeletonList } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Alert, Field, Select, TextArea, TextInput, Tabs } from "@/components/ui/form";
import { fetchCommissions, fetchEventsRange } from "@/lib/queries";
import type { CalendarEvent, Commission, EventKind } from "@/lib/types";
import { EVENT_KIND_LABELS } from "@/lib/constants";
import { canManageCommunityEvents, canManageCommission } from "@/lib/permissions";
import {
  addDays,
  errorMessage,
  formatDateIt,
  formatTime,
  parseISODate,
  startOfWeek,
  todayISO,
  truncate,
  weekDays,
  weekdayIt,
} from "@/lib/utils";

interface FormState {
  id?: string;
  title: string;
  description: string;
  event_date: string;
  start_time: string;
  end_time: string;
  place: string;
  kind: EventKind;
  commission_id: string;
}

const KIND_TONE: Record<EventKind, "notte" | "oro" | "amaranto" | "ok" | "warn" | "neutral"> = {
  comunitario: "notte",
  accademico: "oro",
  liturgico: "amaranto",
  commissione: "ok",
  formazione: "warn",
  altro: "neutral",
};

export function CalendarEventsView() {
  const { supabase, user } = useSession();
  const [monday, setMonday] = useState(() => startOfWeek(new Date()));
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [commissions, setCommissions] = useState<Commission[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [toDelete, setToDelete] = useState<CalendarEvent | null>(null);
  const [view, setView] = useState<"settimana" | "giorno">("settimana");
  const [selectedDay, setSelectedDay] = useState(todayISO());

  const days = useMemo(() => weekDays(monday), [monday]);
  const role = user?.profile.role;
  const myCommissions = user?.commissions ?? [];

  const [form, setForm] = useState<FormState>({
    title: "",
    description: "",
    event_date: todayISO(),
    start_time: "",
    end_time: "",
    place: "",
    kind: "comunitario",
    commission_id: "",
  });

  const load = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    try {
      const [evs, comms] = await Promise.all([
        fetchEventsRange(supabase, days[0], days[6]),
        fetchCommissions(supabase),
      ]);
      setEvents(evs);
      setCommissions(comms);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [supabase, days]);

  useEffect(() => {
    // caricamento differito: evita setState sincrono nel corpo dell'effetto
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  const manageableCommissions = commissions.filter((c) => canManageCommission(role, myCommissions, c.slug));
  const canCreate = manageableCommissions.length > 0 || canManageCommunityEvents(role);

  function canEditEvent(ev: CalendarEvent): boolean {
    if (ev.commission) return canManageCommission(role, myCommissions, ev.commission.slug);
    return canManageCommunityEvents(role);
  }

  function openCreate(day?: string) {
    const defaultCommission = manageableCommissions[0];
    setForm({
      title: "",
      description: "",
      event_date: day ?? (view === "giorno" ? selectedDay : todayISO()),
      start_time: "",
      end_time: "",
      place: "",
      kind: defaultCommission ? "commissione" : "comunitario",
      commission_id: defaultCommission?.id ?? "",
    });
    setFormError(null);
    setOpen(true);
  }

  function openEdit(ev: CalendarEvent) {
    setForm({
      id: ev.id,
      title: ev.title,
      description: ev.description ?? "",
      event_date: ev.event_date,
      start_time: formatTime(ev.start_time),
      end_time: formatTime(ev.end_time),
      place: ev.place ?? "",
      kind: ev.kind,
      commission_id: ev.commission_id ?? "",
    });
    setFormError(null);
    setOpen(true);
  }

  async function save() {
    if (!supabase || !user) return;
    setFormError(null);
    if (form.title.trim().length < 3) return setFormError("Il titolo deve avere almeno 3 caratteri.");
    if (!form.event_date) return setFormError("Indica la data dell'evento.");
    if (form.end_time && form.start_time && form.end_time <= form.start_time)
      return setFormError("L'orario di fine deve essere successivo all'inizio.");

    const commissionId = form.commission_id || null;
    const payload = {
      title: form.title.trim(),
      description: form.description.trim() || null,
      event_date: form.event_date,
      start_time: form.start_time || null,
      end_time: form.end_time || null,
      place: form.place.trim() || null,
      kind: commissionId ? "commissione" : form.kind,
      commission_id: commissionId,
    };

    setSaving(true);
    try {
      if (form.id) {
        const { error: err } = await supabase.from("events").update(payload).eq("id", form.id);
        if (err) throw err;
      } else {
        const { error: err } = await supabase.from("events").insert({ ...payload, created_by: user.profile.id });
        if (err) throw err;
      }
      setOpen(false);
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
      const { error: err } = await supabase.from("events").delete().eq("id", toDelete.id);
      if (err) throw err;
      setToDelete(null);
      await load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  const rangeLabel = `${parseISODate(days[0]).getDate()}–${parseISODate(days[6]).getDate()} ${formatDateIt(days[6]).split(" ").slice(1).join(" ")}`;

  const eventsFor = (iso: string) =>
    events
      .filter((e) => e.event_date === iso)
      .sort((a, b) => (a.start_time ?? "99:99").localeCompare(b.start_time ?? "99:99"));

  const selectedEvents = eventsFor(selectedDay);

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Eventi del calendario"
        subtitle="Eventi straordinari: impegni comunitari, accademici e delle singole commissioni. La routine fissa della settimana è nella scheda «Settimana»."
        action={
          canCreate ? (
            <Button size="sm" icon={<Plus size={15} />} onClick={() => openCreate()}>
              Evento
            </Button>
          ) : undefined
        }
      />

      {error && <Alert tone="danger">{error}</Alert>}

      <div className="flex items-center justify-between gap-2 rounded-xl border border-avorio-3 bg-[#fffdf8] p-2">
        <button className="btn btn-ghost btn-sm" onClick={() => setMonday(addDays(monday, -7))} aria-label="Settimana precedente">
          <ChevronLeft size={16} />
        </button>
        <div className="text-center">
          <p className="text-sm font-semibold text-notte">Settimana {rangeLabel}</p>
          <button
            className="text-[0.7rem] font-semibold text-amaranto hover:underline"
            onClick={() => {
              setMonday(startOfWeek(new Date()));
              setSelectedDay(todayISO());
            }}
          >
            Settimana corrente
          </button>
        </div>
        <button className="btn btn-ghost btn-sm" onClick={() => setMonday(addDays(monday, 7))} aria-label="Settimana successiva">
          <ChevronRight size={16} />
        </button>
      </div>

      <Tabs
        value={view}
        onChange={setView}
        tabs={[
          { value: "settimana", label: "Vista settimana" },
          { value: "giorno", label: "Vista giorno" },
        ]}
      />

      {loading && <SkeletonList rows={4} />}

      {!loading && view === "settimana" && (
        <div className="space-y-2">
          {days.map((iso) => {
            const list = eventsFor(iso);
            const isToday = iso === todayISO();
            return (
              <div
                key={iso}
                className={`rounded-xl border p-3 ${isToday ? "border-notte/30 bg-notte/[0.03]" : "border-avorio-3 bg-[#fffdf8]"}`}
              >
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-sm font-semibold text-notte">
                    {weekdayIt(iso)} <span className="font-normal text-ardesia">· {formatDateIt(iso).replace(/ \d{4}$/, "")}</span>
                    {isToday && <Badge tone="amaranto" className="ml-2">Oggi</Badge>}
                  </p>
                  {canCreate && (
                    <button className="rounded-md p-1 text-ardesia hover:bg-avorio-2" aria-label={`Aggiungi evento ${iso}`} onClick={() => openCreate(iso)}>
                      <Plus size={15} />
                    </button>
                  )}
                </div>
                {list.length === 0 && <p className="text-xs muted">Nessun evento.</p>}
                <div className="space-y-1.5">
                  {list.map((ev) => (
                    <EventRow key={ev.id} event={ev} canEdit={canEditEvent(ev)} onEdit={() => openEdit(ev)} onDelete={() => setToDelete(ev)} />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {!loading && view === "giorno" && (
        <div className="space-y-3">
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
            {days.map((iso) => (
              <button
                key={iso}
                onClick={() => setSelectedDay(iso)}
                className={`shrink-0 rounded-xl border px-3 py-2 text-center ${
                  selectedDay === iso ? "border-notte bg-notte text-white" : "border-avorio-3 bg-[#fffdf8] text-notte"
                }`}
              >
                <span className="block text-[0.6rem] uppercase tracking-wide opacity-80">{weekdayIt(iso).slice(0, 3)}</span>
                <span className="block text-base font-bold">{parseISODate(iso).getDate()}</span>
              </button>
            ))}
          </div>

          <Card>
            <p className="text-sm font-semibold text-notte">{formatDateIt(selectedDay, { withWeekday: true })}</p>
            {selectedEvents.length === 0 && <EmptyState title="Giornata libera" description="Nessun impegno in calendario per questo giorno." />}
            <div className="mt-2 space-y-1.5">
              {selectedEvents.map((ev) => (
                <EventRow key={ev.id} event={ev} canEdit={canEditEvent(ev)} onEdit={() => openEdit(ev)} onDelete={() => setToDelete(ev)} />
              ))}
            </div>
          </Card>
        </div>
      )}

      <p className="text-xs muted">
        Ogni evento di commissione può essere gestito solo dai membri della commissione stessa; gli eventi comunitari da
        Rettore, Formatori e Padri Spirituali.
      </p>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={form.id ? "Modifica evento" : "Nuovo evento"}
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Annulla
            </Button>
            <Button loading={saving} onClick={() => void save()}>
              {form.id ? "Salva modifiche" : "Crea evento"}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {formError && <Alert tone="danger">{formError}</Alert>}
          <Field label="Titolo" required>
            <TextInput value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Es. Turno cucina" />
          </Field>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Data" required>
              <TextInput type="date" value={form.event_date} onChange={(e) => setForm({ ...form, event_date: e.target.value })} />
            </Field>
            <Field label="Inizio">
              <TextInput type="time" value={form.start_time} onChange={(e) => setForm({ ...form, start_time: e.target.value })} />
            </Field>
            <Field label="Fine">
              <TextInput type="time" value={form.end_time} onChange={(e) => setForm({ ...form, end_time: e.target.value })} />
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Luogo">
              <TextInput value={form.place} onChange={(e) => setForm({ ...form, place: e.target.value })} placeholder="Es. Refettorio" />
            </Field>
            <Field label="Commissione" hint="Solo per gli eventi della propria commissione.">
              <Select value={form.commission_id} onChange={(e) => setForm({ ...form, commission_id: e.target.value })}>
                {manageableCommissions.length === 0 || canManageCommunityEvents(role) ? <option value="">Evento comunitario</option> : null}
                {manageableCommissions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          {!form.commission_id && (
            <Field label="Tipologia">
              <Select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as EventKind })}>
                {Object.entries(EVENT_KIND_LABELS)
                  .filter(([k]) => k !== "commissione")
                  .map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
              </Select>
            </Field>
          )}
          <Field label="Descrizione">
            <TextArea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </Field>
        </div>
      </Modal>

      <Modal
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        title="Eliminare l'evento?"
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
          <strong>{truncate(toDelete?.title ?? "", 80)}</strong> verrà rimosso dal calendario della comunità.
        </p>
      </Modal>
    </div>
  );
}

function EventRow({
  event,
  canEdit,
  onEdit,
  onDelete,
}: {
  event: CalendarEvent;
  canEdit: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="flex items-start gap-2 rounded-lg border border-avorio-3 bg-[#fffdf8] px-2.5 py-2">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          {event.start_time && (
            <span className="flex items-center gap-1 font-mono text-xs font-semibold text-amaranto">
              <Clock size={11} />
              {formatTime(event.start_time)}
            </span>
          )}
          <p className="truncate text-sm font-medium text-notte">{event.title}</p>
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.7rem] muted">
          <Badge tone={KIND_TONE[event.kind]}>{event.commission?.name ?? EVENT_KIND_LABELS[event.kind]}</Badge>
          {event.place && (
            <span className="flex items-center gap-0.5">
              <MapPin size={10} /> {event.place}
            </span>
          )}
        </div>
        {event.description && <p className="mt-1 text-xs muted">{truncate(event.description, 120)}</p>}
      </div>
      {canEdit && (
        <div className="flex shrink-0 gap-0.5">
          <button className="rounded-md p-1 text-ardesia hover:bg-avorio-2" onClick={onEdit} aria-label="Modifica evento">
            <Pencil size={13} />
          </button>
          <button className="rounded-md p-1 text-danger hover:bg-[#f9e3e1]" onClick={onDelete} aria-label="Elimina evento">
            <Trash2 size={13} />
          </button>
        </div>
      )}
    </div>
  );
}

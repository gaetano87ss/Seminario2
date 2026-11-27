"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Clock, MapPin, Pencil, Plus, RotateCcw, Save, Trash2 } from "lucide-react";
import { useSession } from "@/components/session-provider";
import { Badge, Card, EmptyState, SectionHeader, SkeletonList } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Alert, Field, Select, Tabs, TextInput } from "@/components/ui/form";
import { CalendarEventsView } from "@/components/views/calendar-events-view";
import {
  fetchEffectiveSchedule,
  fetchScheduleOverrides,
  fetchScheduleTemplates,
  saveScheduleDay,
} from "@/lib/queries";
import type { ScheduleEntry, ScheduleOverride, ScheduleTemplate } from "@/lib/types";
import { SCHEDULE_KIND_LABELS, WEEKDAYS } from "@/lib/constants";
import {
  addDays,
  cn,
  errorMessage,
  formatDateIt,
  formatTime,
  parseISODate,
  startOfWeek,
  todayISO,
  weekDays,
  weekdayIt,
} from "@/lib/utils";

type View = "settimana" | "routine" | "eventi";

interface DraftRow {
  key: string;
  title: string;
  kind: string;
  start_time: string;
  end_time: string;
  place: string;
}

/** Giorno ISO della settimana (1 = lunedì ... 7 = domenica). */
function isoWeekday(iso: string): number {
  const d = parseISODate(iso).getDay();
  return d === 0 ? 7 : d;
}

let seq = 0;
const newKey = () => `r${++seq}`;

function emptyRow(start = "07:00"): DraftRow {
  return { key: newKey(), title: "", kind: "liturgico", start_time: start, end_time: "", place: "" };
}

function toDrafts(templates: ScheduleTemplate[], weekday: number): DraftRow[] {
  return templates
    .filter((t) => t.weekday === weekday)
    .sort((a, b) => a.start_time.localeCompare(b.start_time))
    .map((t) => ({
      key: t.id,
      title: t.title,
      kind: t.kind,
      start_time: formatTime(t.start_time),
      end_time: formatTime(t.end_time),
      place: t.place ?? "",
    }));
}

const KIND_TONE: Record<string, "amaranto" | "notte" | "oro" | "warn" | "neutral"> = {
  liturgico: "amaranto",
  comunitario: "notte",
  accademico: "oro",
  formazione: "warn",
  altro: "neutral",
};

export function CalendarScheduleView() {
  const { supabase, user } = useSession();
  const [view, setView] = useState<View>("settimana");
  const [monday, setMonday] = useState(() => startOfWeek(new Date()));
  const [templates, setTemplates] = useState<ScheduleTemplate[]>([]);
  const [entries, setEntries] = useState<ScheduleEntry[]>([]);
  const [overrides, setOverrides] = useState<ScheduleOverride[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Editor della routine fissa
  const [editWeekday, setEditWeekday] = useState<number>(() => isoWeekday(todayISO()));
  const [drafts, setDrafts] = useState<DraftRow[]>([]);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  // Appuntamento valido per una sola data
  const [exceptionDay, setExceptionDay] = useState<string | null>(null);
  const [exceptionForm, setExceptionForm] = useState({
    title: "",
    kind: "liturgico",
    start_time: "07:00",
    end_time: "",
    place: "",
  });

  const role = user?.profile.role;
  const isRettore = role === "rettore";
  const canException = isRettore || role === "formatore" || role === "padre_spirituale";

  const days = useMemo(() => weekDays(monday), [monday]);

  const load = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    try {
      const [tpl, eff, ovr] = await Promise.all([
        fetchScheduleTemplates(supabase),
        fetchEffectiveSchedule(supabase, days[0], days[6]),
        fetchScheduleOverrides(supabase, days[0], days[6]),
      ]);
      setTemplates(tpl);
      setEntries(eff);
      setOverrides(ovr);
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

  useEffect(() => {
    // riempie l'editor quando cambiano i dati o il giorno scelto (mai con modifiche in sospeso)
    if (dirty) return;
    const t = setTimeout(() => setDrafts(toDrafts(templates, editWeekday)), 0);
    return () => clearTimeout(t);
  }, [templates, editWeekday, dirty]);

  const rowsFor = (iso: string) => entries.filter((e) => e.day === iso);
  const weekdayLabel = WEEKDAYS.find((w) => w.value === editWeekday)?.label ?? "";
  const weekdayCount = templates.filter((t) => t.weekday === editWeekday).length;

  function addRow() {
    setDrafts((prev) => [...prev, emptyRow(prev[prev.length - 1]?.start_time || "07:00")]);
    setDirty(true);
  }

  function updateRow(key: string, patch: Partial<DraftRow>) {
    setDrafts((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
    setDirty(true);
  }

  function removeRow(key: string) {
    setDrafts((prev) => prev.filter((r) => r.key !== key));
    setDirty(true);
  }

  async function saveDay() {
    if (!supabase) return;
    setFormError(null);
    setMsg(null);
    const clean = drafts.filter((r) => r.title.trim() && r.start_time);
    for (const r of clean) {
      if (r.end_time && r.end_time <= r.start_time) {
        return setFormError(`«${r.title}»: l'orario di fine deve essere successivo all'inizio.`);
      }
    }
    setSaving(true);
    try {
      const n = await saveScheduleDay(
        supabase,
        editWeekday,
        clean.map((r) => ({
          title: r.title.trim(),
          kind: r.kind,
          start_time: r.start_time,
          end_time: r.end_time || null,
          place: r.place.trim() || null,
        })),
      );
      setDirty(false);
      setMsg(`Giorno salvato: ${n} ${n === 1 ? "appuntamento" : "appuntamenti"}. La routine vale per tutte le settimane.`);
      await load();
    } catch (e) {
      setFormError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  async function addException(day: string) {
    if (!supabase) return;
    setFormError(null);
    if (exceptionForm.title.trim().length < 3) return setFormError("Il titolo deve avere almeno 3 caratteri.");
    if (!exceptionForm.start_time) return setFormError("Indica l'orario.");
    setSaving(true);
    try {
      const { error: err } = await supabase.from("schedule_overrides").insert({
        day,
        action: "extra",
        title: exceptionForm.title.trim(),
        kind: exceptionForm.kind,
        start_time: exceptionForm.start_time,
        end_time: exceptionForm.end_time || null,
        place: exceptionForm.place.trim() || null,
        created_by: user?.profile.id ?? null,
      });
      if (err) throw err;
      setExceptionDay(null);
      setExceptionForm({ title: "", kind: "liturgico", start_time: "07:00", end_time: "", place: "" });
      await load();
    } catch (e) {
      setFormError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  async function deleteOverride(id: string) {
    if (!supabase) return;
    setError(null);
    try {
      const { error: err } = await supabase.from("schedule_overrides").delete().eq("id", id);
      if (err) throw err;
      await load();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  const rangeLabel = `${parseISODate(days[0]).getDate()}–${parseISODate(days[6]).getDate()} ${formatDateIt(days[6])
    .split(" ")
    .slice(1)
    .join(" ")}`;

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Calendario"
        subtitle="La routine fissa della casa: ogni giorno della settimana con i suoi orari. Il Rettore la imposta una volta e si ripete."
      />

      {error && <Alert tone="danger">{error}</Alert>}

      <Tabs
        value={view}
        onChange={(v) => setView(v)}
        tabs={[
          { value: "settimana", label: "Settimana" },
          { value: "routine", label: "Routine fissa" },
          { value: "eventi", label: "Eventi" },
        ]}
      />

      {/* ---------------------------------------------------------------- */}
      {/* Settimana: i 7 giorni con i rispettivi orari                     */}
      {/* ---------------------------------------------------------------- */}
      {view !== "eventi" && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-avorio-3 bg-[#fffdf8] p-2">
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => setMonday(addDays(monday, -7))}
            aria-label="Settimana precedente"
          >
            <ChevronLeft size={16} />
          </button>
          <div className="text-center">
            <p className="text-sm font-semibold text-notte">Settimana {rangeLabel}</p>
            <button
              className="text-[0.7rem] font-semibold text-amaranto hover:underline"
              onClick={() => setMonday(startOfWeek(new Date()))}
            >
              Torna alla settimana corrente
            </button>
          </div>
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => setMonday(addDays(monday, 7))}
            aria-label="Settimana successiva"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      )}

      {loading && view !== "eventi" && <SkeletonList rows={5} />}

      {!loading && view === "settimana" && (
        <div className="space-y-2">
          {templates.length === 0 && (
            <Card className="border-l-4 border-l-oro">
              <p className="text-sm font-semibold text-notte">La routine settimanale non è ancora impostata.</p>
              <p className="mt-1 text-sm muted">
                {isRettore
                  ? "Apri «Routine fissa» e inserisci gli appuntamenti di ogni giorno: Lodi 7:00, S. Messa 7:30, e così via."
                  : "Il Rettore la imposterà a breve: da quel momento ogni settimana comparirà qui."}
              </p>
              {isRettore && (
                <Button size="sm" className="mt-2" icon={<Pencil size={14} />} onClick={() => setView("routine")}>
                  Imposta la routine
                </Button>
              )}
            </Card>
          )}

          {days.map((iso) => {
            const rows = rowsFor(iso);
            const isToday = iso === todayISO();
            return (
              <div
                key={iso}
                className={cn(
                  "rounded-xl border p-3",
                  isToday ? "border-notte/30 bg-notte/[0.03]" : "border-avorio-3 bg-[#fffdf8]",
                )}
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-notte">
                    {weekdayIt(iso)}{" "}
                    <span className="font-normal text-ardesia">· {formatDateIt(iso).replace(/ \d{4}$/, "")}</span>
                    {isToday && (
                      <Badge tone="amaranto" className="ml-2">
                        Oggi
                      </Badge>
                    )}
                  </p>
                  {canException && (
                    <button
                      className="rounded-md p-1 text-ardesia hover:bg-avorio-2"
                      aria-label={`Aggiungi un appuntamento solo per il ${formatDateIt(iso)}`}
                      onClick={() => {
                        setFormError(null);
                        setExceptionDay(iso);
                      }}
                    >
                      <Plus size={15} />
                    </button>
                  )}
                </div>

                {rows.length === 0 && <p className="text-xs muted">Nessun appuntamento in questo giorno.</p>}

                <div className="space-y-1">
                  {rows.map((r) => {
                    const override = overrides.find((o) => o.id === r.override_id);
                    return (
                      <div
                        key={`${iso}-${r.title}-${r.start_time}-${r.source}-${r.override_id ?? ""}`}
                        className="flex items-start gap-2 rounded-lg border border-avorio-3 bg-[#fffdf8] px-2.5 py-1.5"
                      >
                        <span className="w-12 shrink-0 pt-0.5 font-mono text-xs font-semibold text-amaranto">
                          {formatTime(r.start_time)}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-notte">{r.title}</p>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.68rem] muted">
                            <Badge tone={KIND_TONE[r.kind] ?? "neutral"}>
                              {SCHEDULE_KIND_LABELS[r.kind as keyof typeof SCHEDULE_KIND_LABELS] ?? r.kind}
                            </Badge>
                            {r.end_time && (
                              <span className="flex items-center gap-0.5">
                                <Clock size={10} /> fino alle {formatTime(r.end_time)}
                              </span>
                            )}
                            {r.place && (
                              <span className="flex items-center gap-0.5">
                                <MapPin size={10} /> {r.place}
                              </span>
                            )}
                            {r.source !== "griglia" && <Badge tone="warn">solo oggi</Badge>}
                          </div>
                        </div>
                        {override && r.source === "aggiunto" && canException && (
                          <button
                            className="rounded-md p-1 text-danger hover:bg-[#f9e3e1]"
                            onClick={() => void deleteOverride(override.id)}
                            aria-label="Annulla questa aggiunta"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}

          <p className="text-xs muted">
            Gli orari si ripetono uguali ogni settimana. Il segno «solo oggi» indica un appuntamento valido unicamente per
            quella data.
          </p>
        </div>
      )}

      {/* ---------------------------------------------------------------- */}
      {/* Routine fissa: un giorno alla volta, con i suoi orari            */}
      {/* ---------------------------------------------------------------- */}
      {!loading && view === "routine" && (
        <div className="space-y-3">
          <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
            {WEEKDAYS.map((w) => {
              const count = templates.filter((t) => t.weekday === w.value).length;
              return (
                <button
                  key={w.value}
                  onClick={() => {
                    if (dirty && !window.confirm("Ci sono modifiche non salvate. Cambiare giorno e perderle?")) return;
                    setDirty(false);
                    setEditWeekday(w.value);
                    setMsg(null);
                    setFormError(null);
                  }}
                  className={cn(
                    "shrink-0 rounded-xl border px-3 py-2 text-center",
                    editWeekday === w.value
                      ? "border-notte bg-notte text-white"
                      : "border-avorio-3 bg-[#fffdf8] text-notte",
                  )}
                >
                  <span className="block text-xs font-semibold">{w.short}</span>
                  <span className={cn("block text-[0.62rem]", editWeekday === w.value ? "text-white/70" : "muted")}>
                    {count} {count === 1 ? "orario" : "orari"}
                  </span>
                </button>
              );
            })}
          </div>

          <Card>
            <div className="mb-3 flex items-center justify-between gap-2">
              <div>
                <p className="font-display text-lg font-semibold text-notte">{weekdayLabel}</p>
                <p className="text-xs muted">
                  {weekdayCount === 0
                    ? "Nessun appuntamento impostato."
                    : `${weekdayCount} ${weekdayCount === 1 ? "appuntamento" : "appuntamenti"}, ripetuti ogni ${weekdayLabel.toLowerCase()}.`}
                </p>
              </div>
              {isRettore && (
                <Button size="sm" variant="ghost" icon={<Plus size={14} />} onClick={addRow}>
                  Aggiungi
                </Button>
              )}
            </div>

            {!isRettore && <Alert tone="info">Solo il Rettore può modificare la routine fissa della settimana.</Alert>}
            {formError && <Alert tone="danger">{formError}</Alert>}
            {msg && <Alert tone="ok">{msg}</Alert>}

            <div className="mt-2 space-y-2">
              {drafts.length === 0 && (
                <EmptyState
                  title="Giornata senza appuntamenti"
                  description={
                    isRettore
                      ? "Aggiungi il primo orario di questa giornata."
                      : "Il Rettore non ha ancora impostato orari per questo giorno."
                  }
                />
              )}
              {drafts.map((r, i) => (
                <div key={r.key} className="rounded-lg border border-avorio-3 bg-[#fffdf8] p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[0.65rem] font-bold uppercase tracking-wider text-oro">
                      Appuntamento {i + 1}
                    </span>
                    {isRettore && (
                      <button
                        className="rounded-md p-1 text-danger hover:bg-[#f9e3e1]"
                        onClick={() => removeRow(r.key)}
                        aria-label="Rimuovi appuntamento"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                  <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
                    <Field label="Titolo" required className="sm:col-span-2">
                      <TextInput
                        value={r.title}
                        disabled={!isRettore}
                        placeholder="Es. Lodi, S. Messa, Colazione"
                        onChange={(e) => updateRow(r.key, { title: e.target.value })}
                      />
                    </Field>
                    <Field label="Inizio" required>
                      <TextInput
                        type="time"
                        value={r.start_time}
                        disabled={!isRettore}
                        onChange={(e) => updateRow(r.key, { start_time: e.target.value })}
                      />
                    </Field>
                    <Field label="Fine">
                      <TextInput
                        type="time"
                        value={r.end_time}
                        disabled={!isRettore}
                        onChange={(e) => updateRow(r.key, { end_time: e.target.value })}
                      />
                    </Field>
                    <Field label="Tipo">
                      <Select
                        value={r.kind}
                        disabled={!isRettore}
                        onChange={(e) => updateRow(r.key, { kind: e.target.value })}
                      >
                        {Object.entries(SCHEDULE_KIND_LABELS).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <Field label="Luogo">
                      <TextInput
                        value={r.place}
                        disabled={!isRettore}
                        placeholder="Es. Cappella"
                        onChange={(e) => updateRow(r.key, { place: e.target.value })}
                      />
                    </Field>
                  </div>
                </div>
              ))}
            </div>

            {isRettore && (
              <div className="mt-3 flex flex-wrap gap-2 border-t border-avorio-3 pt-3">
                <Button loading={saving} icon={!saving ? <Save size={15} /> : undefined} onClick={() => void saveDay()}>
                  Salva {weekdayLabel.toLowerCase()}
                </Button>
                <Button
                  variant="ghost"
                  icon={<RotateCcw size={14} />}
                  disabled={!dirty}
                  onClick={() => {
                    setDrafts(toDrafts(templates, editWeekday));
                    setDirty(false);
                    setFormError(null);
                    setMsg(null);
                  }}
                >
                  Annulla modifiche
                </Button>
              </div>
            )}
          </Card>

          <Card>
            <SectionHeader title="Come funziona" />
            <ul className="space-y-1.5 text-sm muted">
              <li>• Ogni giorno della settimana ha la sua lista di orari: Lodi 7:00, S. Messa 7:30, e così via.</li>
              <li>• Quello che salvi qui vale per tutte le settimane, senza doverlo ripetere.</li>
              <li>
                • Se un giorno cambia qualcosa (festa, uscita, orario spostato), aggiungilo dalla scheda «Settimana» con il
                «+» di quella data: vale solo per quel giorno.
              </li>
              <li>• Le modifiche alla routine fissa le fa il Rettore.</li>
            </ul>
          </Card>
        </div>
      )}

      {/* ---------------------------------------------------------------- */}
      {/* Eventi straordinari (vecchio calendario, ora secondario)         */}
      {/* ---------------------------------------------------------------- */}
      {view === "eventi" && <CalendarEventsView />}

      {/* Modal: appuntamento valido solo per una data */}
      <Modal
        open={!!exceptionDay}
        onClose={() => setExceptionDay(null)}
        title={exceptionDay ? `Aggiunta per ${formatDateIt(exceptionDay, { withWeekday: true })}` : "Aggiunta"}
        footer={
          <>
            <Button variant="ghost" onClick={() => setExceptionDay(null)}>
              Annulla
            </Button>
            <Button loading={saving} onClick={() => exceptionDay && void addException(exceptionDay)}>
              Aggiungi
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {formError && <Alert tone="danger">{formError}</Alert>}
          <p className="text-sm muted">
            Questo appuntamento comparirà solo in questa data: la routine settimanale resta com&apos;è.
          </p>
          <Field label="Titolo" required>
            <TextInput
              value={exceptionForm.title}
              onChange={(e) => setExceptionForm({ ...exceptionForm, title: e.target.value })}
              placeholder="Es. S. Messa presieduta dal Vescovo"
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Inizio" required>
              <TextInput
                type="time"
                value={exceptionForm.start_time}
                onChange={(e) => setExceptionForm({ ...exceptionForm, start_time: e.target.value })}
              />
            </Field>
            <Field label="Fine">
              <TextInput
                type="time"
                value={exceptionForm.end_time}
                onChange={(e) => setExceptionForm({ ...exceptionForm, end_time: e.target.value })}
              />
            </Field>
            <Field label="Tipo">
              <Select
                value={exceptionForm.kind}
                onChange={(e) => setExceptionForm({ ...exceptionForm, kind: e.target.value })}
              >
                {Object.entries(SCHEDULE_KIND_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Luogo">
              <TextInput
                value={exceptionForm.place}
                onChange={(e) => setExceptionForm({ ...exceptionForm, place: e.target.value })}
                placeholder="Es. Cappella"
              />
            </Field>
          </div>
        </div>
      </Modal>
    </div>
  );
}

"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Clock, MapPin, Pencil, Plus, Sparkles, Trash2 } from "lucide-react";
import { useSession } from "@/components/session-provider";
import { Badge, Card, EmptyState, SectionHeader, SkeletonList } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Alert, Field, Select, TextArea, TextInput } from "@/components/ui/form";
import { fetchCelebrationTimes, fetchLiturgyDay } from "@/lib/queries";
import type { CelebrationKind, CelebrationTime, LiturgyDay } from "@/lib/types";
import { CELEBRATION_KIND_LABELS, LITURGICAL_COLORS } from "@/lib/constants";
import { canManageLiturgy } from "@/lib/permissions";
import { addDays, errorMessage, formatDateIt, formatTime, parseISODate, toISODate, todayISO, weekdayIt } from "@/lib/utils";

type LiturgyForm = Omit<LiturgyDay, "id" | "created_at" | "updated_at" | "created_by">;

function emptyDay(day: string): LiturgyForm {
  return {
    day,
    liturgical_time: "",
    psalm_week: "",
    celebration: "",
    celebration_color: null,
    lodi: "",
    ora_media: "",
    vespri: "",
    compieta: "",
    notes: "",
    extra_events: "",
  };
}

export function LiturgyView() {
  const { supabase, user } = useSession();
  const [day, setDay] = useState(todayISO());
  const [liturgy, setLiturgy] = useState<LiturgyDay | null>(null);
  const [times, setTimes] = useState<CelebrationTime[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [dayForm, setDayForm] = useState<LiturgyForm | null>(null);
  const [timeForm, setTimeForm] = useState<{ id?: string; kind: CelebrationKind; title: string; time: string; place: string; notes: string } | null>(null);

  const canEdit = canManageLiturgy(user?.profile.role, user?.commissions ?? []);

  const load = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    try {
      const [l, t] = await Promise.all([fetchLiturgyDay(supabase, day), fetchCelebrationTimes(supabase, day)]);
      setLiturgy(l);
      setTimes(t);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [supabase, day]);

  useEffect(() => {
    // caricamento differito: evita setState sincrono nel corpo dell'effetto
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  const isToday = day === todayISO();

  async function saveDay() {
    if (!supabase || !user || !dayForm) return;
    setFormError(null);
    setSaving(true);
    try {
      const payload = {
        ...dayForm,
        liturgical_time: dayForm.liturgical_time?.trim() || null,
        psalm_week: dayForm.psalm_week?.trim() || null,
        celebration: dayForm.celebration?.trim() || null,
        lodi: dayForm.lodi?.trim() || null,
        ora_media: dayForm.ora_media?.trim() || null,
        vespri: dayForm.vespri?.trim() || null,
        compieta: dayForm.compieta?.trim() || null,
        notes: dayForm.notes?.trim() || null,
        extra_events: dayForm.extra_events?.trim() || null,
        created_by: user.profile.id,
      };
      const { error: err } = liturgy
        ? await supabase.from("liturgy_days").update(payload).eq("id", liturgy.id)
        : await supabase.from("liturgy_days").insert(payload);
      if (err) throw err;
      setDayForm(null);
      await load();
    } catch (e) {
      setFormError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  async function saveTime() {
    if (!supabase || !user || !timeForm) return;
    setFormError(null);
    if (!timeForm.time) return setFormError("Indica l'orario.");
    setSaving(true);
    try {
      const payload = {
        day,
        kind: timeForm.kind,
        title: timeForm.title.trim() || null,
        time: timeForm.time,
        place: timeForm.place.trim() || null,
        notes: timeForm.notes.trim() || null,
        created_by: user.profile.id,
      };
      const { error: err } = timeForm.id
        ? await supabase.from("celebration_times").update(payload).eq("id", timeForm.id)
        : await supabase.from("celebration_times").insert(payload);
      if (err) throw err;
      setTimeForm(null);
      await load();
    } catch (e) {
      setFormError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  async function removeTime(id: string) {
    if (!supabase) return;
    setError(null);
    try {
      const { error: err } = await supabase.from("celebration_times").delete().eq("id", id);
      if (err) throw err;
      await load();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  const colorInfo = useMemo(
    () => (liturgy?.celebration_color ? LITURGICAL_COLORS[liturgy.celebration_color as keyof typeof LITURGICAL_COLORS] : null),
    [liturgy],
  );

  return (
    <div className="space-y-4">
      <SectionHeader title="Liturgia e orari" subtitle="Liturgia delle Ore, celebrazioni ed eventi della giornata." />

      <div className="flex items-center justify-between gap-2 rounded-xl border border-avorio-3 bg-[#fffdf8] p-2">
        <button className="btn btn-ghost btn-sm" onClick={() => setDay(toISODate(addDays(parseISODate(day), -1)))} aria-label="Giorno precedente">
          <ChevronLeft size={16} />
        </button>
        <div className="text-center">
          <p className="text-sm font-semibold text-notte">{formatDateIt(day, { withWeekday: true })}</p>
          {!isToday && (
            <button className="text-[0.7rem] font-semibold text-amaranto hover:underline" onClick={() => setDay(todayISO())}>
              Torna a oggi
            </button>
          )}
        </div>
        <div className="flex items-center gap-1">
          <TextInput
            type="date"
            value={day}
            onChange={(e) => e.target.value && setDay(e.target.value)}
            className="w-[8.5rem] !py-1.5 !text-xs"
            aria-label="Scegli la data"
          />
          <button className="btn btn-ghost btn-sm" onClick={() => setDay(toISODate(addDays(parseISODate(day), 1)))} aria-label="Giorno successivo">
            <ChevronRight size={16} />
          </button>
        </div>
      </div>

      {error && <Alert tone="danger">{error}</Alert>}
      {loading && <SkeletonList rows={2} />}

      {!loading && (
        <>
          <Card>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[0.65rem] font-bold uppercase tracking-wider text-oro">Liturgia del giorno</p>
                <h2 className="mt-0.5 font-display text-xl font-semibold text-notte">
                  {liturgy?.celebration || weekdayIt(day)}
                </h2>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {liturgy?.liturgical_time && <Badge tone="notte">{liturgy.liturgical_time}</Badge>}
                  {liturgy?.psalm_week && <Badge tone="neutral">{liturgy.psalm_week}</Badge>}
                  {colorInfo && (
                    <Badge tone="oro">
                      <span className="h-2 w-2 rounded-full border border-black/10" style={{ background: colorInfo.hex }} />
                      {colorInfo.label}
                    </Badge>
                  )}
                </div>
              </div>
              {canEdit && (
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<Pencil size={13} />}
                  onClick={() => {
                    setDayForm(
                      liturgy
                        ? {
                            day: liturgy.day,
                            liturgical_time: liturgy.liturgical_time ?? "",
                            psalm_week: liturgy.psalm_week ?? "",
                            celebration: liturgy.celebration ?? "",
                            celebration_color: liturgy.celebration_color,
                            lodi: liturgy.lodi ?? "",
                            ora_media: liturgy.ora_media ?? "",
                            vespri: liturgy.vespri ?? "",
                            compieta: liturgy.compieta ?? "",
                            notes: liturgy.notes ?? "",
                            extra_events: liturgy.extra_events ?? "",
                          }
                        : emptyDay(day),
                    );
                    setFormError(null);
                  }}
                >
                  {liturgy ? "Modifica" : "Compila"}
                </Button>
              )}
            </div>

            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {(
                [
                  ["Lodi", liturgy?.lodi],
                  ["Ora Media", liturgy?.ora_media],
                  ["Vespri", liturgy?.vespri],
                  ["Compieta", liturgy?.compieta],
                ] as const
              ).map(([label, value]) => (
                <div key={label} className="rounded-lg bg-avorio-2 px-3 py-2">
                  <p className="text-[0.6rem] font-bold uppercase tracking-wider text-ardesia">{label}</p>
                  <p className="whitespace-pre-line text-sm text-notte">{value || "—"}</p>
                </div>
              ))}
            </div>

            {liturgy?.notes && (
              <p className="mt-3 whitespace-pre-line rounded-lg border border-avorio-3 px-3 py-2 text-sm muted">
                {liturgy.notes}
              </p>
            )}
            {liturgy?.extra_events && (
              <div className="mt-2 rounded-lg border border-amaranto/25 bg-amaranto/[0.04] px-3 py-2">
                <p className="text-[0.6rem] font-bold uppercase tracking-wider text-amaranto">Eventi extra e variazioni</p>
                <p className="whitespace-pre-line text-sm text-notte">{liturgy.extra_events}</p>
              </div>
            )}
          </Card>

          <Card>
            <SectionHeader
              title="Orari delle celebrazioni"
              icon={<Clock size={18} className="text-oro" />}
              action={
                canEdit ? (
                  <Button
                    size="sm"
                    icon={<Plus size={14} />}
                    onClick={() => {
                      setTimeForm({ kind: "s_messa", title: "", time: "07:30", place: "Cappella Maggiore", notes: "" });
                      setFormError(null);
                    }}
                  >
                    Aggiungi
                  </Button>
                ) : undefined
              }
            />
            {times.length === 0 && (
              <EmptyState title="Nessun orario per questo giorno" description={canEdit ? "Aggiungi le celebrazioni con il pulsante «Aggiungi»." : "Gli orari non sono ancora stati pubblicati."} />
            )}
            <div className="space-y-2">
              {times.map((t) => (
                <div key={t.id} className="flex items-start gap-3 rounded-lg border border-avorio-3 px-3 py-2">
                  <span className="w-14 shrink-0 font-mono text-sm font-semibold text-amaranto">{formatTime(t.time)}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-notte">{t.title || CELEBRATION_KIND_LABELS[t.kind]}</p>
                    {t.place && (
                      <p className="flex items-center gap-1 text-xs muted">
                        <MapPin size={11} /> {t.place}
                      </p>
                    )}
                    {t.notes && <p className="text-xs muted">{t.notes}</p>}
                  </div>
                  {canEdit && (
                    <div className="flex gap-1">
                      <button
                        className="rounded-md p-1.5 text-ardesia hover:bg-avorio-2"
                        aria-label="Modifica orario"
                        onClick={() => {
                          setTimeForm({
                            id: t.id,
                            kind: t.kind,
                            title: t.title ?? "",
                            time: formatTime(t.time),
                            place: t.place ?? "",
                            notes: t.notes ?? "",
                          });
                          setFormError(null);
                        }}
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        className="rounded-md p-1.5 text-danger hover:bg-[#f9e3e1]"
                        aria-label="Elimina orario"
                        onClick={() => void removeTime(t.id)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </Card>

          {!canEdit && (
            <p className="flex items-center gap-1.5 text-xs muted">
              <Sparkles size={12} /> La liturgia è curata dai Padri Spirituali, dal Rettore, dai Formatori e dal
              responsabile della commissione Liturgia.
            </p>
          )}
        </>
      )}

      {/* Modale liturgia del giorno */}
      <Modal
        open={!!dayForm}
        onClose={() => setDayForm(null)}
        title="Liturgia del giorno"
        description={formatDateIt(day, { withWeekday: true })}
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDayForm(null)}>
              Annulla
            </Button>
            <Button loading={saving} onClick={() => void saveDay()}>
              Salva
            </Button>
          </>
        }
      >
        {dayForm && (
          <div className="space-y-3">
            {formError && <Alert tone="danger">{formError}</Alert>}
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Tempo liturgico">
                <TextInput value={dayForm.liturgical_time ?? ""} onChange={(e) => setDayForm({ ...dayForm, liturgical_time: e.target.value })} placeholder="Es. Tempo Ordinario" />
              </Field>
              <Field label="Settimana del Salterio">
                <TextInput value={dayForm.psalm_week ?? ""} onChange={(e) => setDayForm({ ...dayForm, psalm_week: e.target.value })} placeholder="Es. I settimana" />
              </Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Memoria / Festa / Solennità">
                <TextInput value={dayForm.celebration ?? ""} onChange={(e) => setDayForm({ ...dayForm, celebration: e.target.value })} />
              </Field>
              <Field label="Colore liturgico">
                <Select
                  value={dayForm.celebration_color ?? ""}
                  onChange={(e) =>
                    setDayForm({
                      ...dayForm,
                      celebration_color: (e.target.value || null) as LiturgyForm["celebration_color"],
                    })
                  }
                >
                  <option value="">—</option>
                  {Object.entries(LITURGICAL_COLORS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Lodi">
                <TextArea rows={2} value={dayForm.lodi ?? ""} onChange={(e) => setDayForm({ ...dayForm, lodi: e.target.value })} />
              </Field>
              <Field label="Ora Media">
                <TextArea rows={2} value={dayForm.ora_media ?? ""} onChange={(e) => setDayForm({ ...dayForm, ora_media: e.target.value })} />
              </Field>
              <Field label="Vespri">
                <TextArea rows={2} value={dayForm.vespri ?? ""} onChange={(e) => setDayForm({ ...dayForm, vespri: e.target.value })} />
              </Field>
              <Field label="Compieta">
                <TextArea rows={2} value={dayForm.compieta ?? ""} onChange={(e) => setDayForm({ ...dayForm, compieta: e.target.value })} />
              </Field>
            </div>
            <Field label="Note / inni / letture">
              <TextArea rows={3} value={dayForm.notes ?? ""} onChange={(e) => setDayForm({ ...dayForm, notes: e.target.value })} />
            </Field>
            <Field label="Eventi extra e variazioni straordinarie" hint="Incontri formativi, conferenze, ritiri, uscite, variazioni d'orario.">
              <TextArea rows={3} value={dayForm.extra_events ?? ""} onChange={(e) => setDayForm({ ...dayForm, extra_events: e.target.value })} />
            </Field>
          </div>
        )}
      </Modal>

      {/* Modale orario */}
      <Modal
        open={!!timeForm}
        onClose={() => setTimeForm(null)}
        title={timeForm?.id ? "Modifica orario" : "Nuovo orario"}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setTimeForm(null)}>
              Annulla
            </Button>
            <Button loading={saving} onClick={() => void saveTime()}>
              Salva
            </Button>
          </>
        }
      >
        {timeForm && (
          <div className="space-y-3">
            {formError && <Alert tone="danger">{formError}</Alert>}
            <Field label="Celebrazione">
              <Select value={timeForm.kind} onChange={(e) => setTimeForm({ ...timeForm, kind: e.target.value as CelebrationKind })}>
                {Object.entries(CELEBRATION_KIND_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Orario" required>
                <TextInput type="time" value={timeForm.time} onChange={(e) => setTimeForm({ ...timeForm, time: e.target.value })} />
              </Field>
              <Field label="Luogo">
                <TextInput value={timeForm.place} onChange={(e) => setTimeForm({ ...timeForm, place: e.target.value })} placeholder="Cappella Maggiore" />
              </Field>
            </div>
            <Field label="Titolo (facoltativo)">
              <TextInput value={timeForm.title} onChange={(e) => setTimeForm({ ...timeForm, title: e.target.value })} />
            </Field>
            <Field label="Note">
              <TextInput value={timeForm.notes} onChange={(e) => setTimeForm({ ...timeForm, notes: e.target.value })} />
            </Field>
          </div>
        )}
      </Modal>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  Clock,
  LayoutGrid,
  MapPin,
  Megaphone,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import { useSession } from "@/components/session-provider";
import { Card, Badge, EmptyState, SectionHeader } from "@/components/ui/primitives";
import { Alert } from "@/components/ui/form";
import { InstallGuide } from "@/components/install-guide";
import {
  fetchCelebrationTimes,
  fetchCommunications,
  fetchEquipeMeetings,
  fetchEventsRange,
  fetchLiturgyDay,
  fetchNotices,
} from "@/lib/queries";
import type { CelebrationTime, Communication, EquipeMeeting, CalendarEvent, LiturgyDay, Notice } from "@/lib/types";
import { CELEBRATION_KIND_LABELS, EQUIPE_STATUS_LABELS, LITURGICAL_COLORS, PRIORITY_LABELS } from "@/lib/constants";
import { isEquipeMember } from "@/lib/permissions";
import { fetchEffectiveSchedule } from "@/lib/queries";
import type { ScheduleEntry } from "@/lib/types";
import { SCHEDULE_KIND_LABELS } from "@/lib/constants";
import { errorMessage, formatDateIt, formatTime, relativeTimeIt, todayISO, truncate, weekdayIt } from "@/lib/utils";

interface DashboardData {
  directives: Communication[];
  liturgy: LiturgyDay | null;
  times: CelebrationTime[];
  equipe: EquipeMeeting[];
  notices: Notice[];
  todayEvents: CalendarEvent[];
  schedule: ScheduleEntry[];
}

export function DashboardView() {
  const { supabase, user } = useSession();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const today = todayISO();

  useEffect(() => {
    if (!supabase || !user) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const equipeVisible = isEquipeMember(user.profile.role);
        const [directives, liturgy, times, notices, todayEvents, equipe, schedule] = await Promise.all([
          fetchCommunications(supabase, "rettore"),
          fetchLiturgyDay(supabase, today),
          fetchCelebrationTimes(supabase, today),
          fetchNotices(supabase),
          fetchEventsRange(supabase, today, today),
          equipeVisible ? fetchEquipeMeetings(supabase) : Promise.resolve([] as EquipeMeeting[]),
          fetchEffectiveSchedule(supabase, today, today),
        ]);
        if (cancelled) return;
        const upcoming = (equipe as EquipeMeeting[])
          .filter((m) => m.meeting_date >= today && m.status !== "annullata")
          .sort((a, b) => a.meeting_date.localeCompare(b.meeting_date))
          .slice(0, 3);
        setData({
          directives: (directives as Communication[]).filter((c) => !c.archived).slice(0, 3),
          liturgy,
          times,
          notices: (notices as Notice[]).slice(0, 3),
          todayEvents: todayEvents as CalendarEvent[],
          schedule: schedule as ScheduleEntry[],
          equipe: upcoming,
        });
      } catch (e) {
        if (!cancelled) setError(errorMessage(e));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [supabase, user, today]);

  const equipeVisible = isEquipeMember(user?.profile.role);
  const firstName = user?.profile.first_name ?? "";

  return (
    <div className="space-y-5">
      <section className="fade-up">
        <p className="text-[0.7rem] font-bold uppercase tracking-[0.2em] text-oro">
          {weekdayIt(today)} · {formatDateIt(today)}
        </p>
        <h1 className="mt-1 font-display text-3xl font-semibold leading-tight text-notte">
          Buongiorno{firstName ? `, ${firstName}` : ""}.
        </h1>
        <p className="mt-1 text-sm muted">Ecco il riepilogo della giornata nella comunità.</p>
      </section>

      {error && <Alert tone="danger">{error}</Alert>}

      {/* Box Direttive del Rettore — sempre visibile */}
      <Card className="border-l-4 border-l-amaranto">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-amaranto/10 text-amaranto">
              <Megaphone size={18} />
            </span>
            <div>
              <p className="text-[0.65rem] font-bold uppercase tracking-wider text-amaranto">Direttive generali</p>
              <h2 className="font-display text-lg font-semibold leading-tight text-notte">Dal Rettore</h2>
            </div>
          </div>
          <Link href="/direttive" className="btn btn-ghost btn-sm">
            Tutte <ArrowRight size={14} />
          </Link>
        </div>

        <div className="mt-3 space-y-2">
          {loading && <div className="skeleton h-14 w-full" />}
          {!loading && data?.directives.length === 0 && (
            <p className="rounded-lg bg-avorio-2 px-3 py-2 text-sm muted">
              Nessuna direttiva pubblicata al momento.
            </p>
          )}
          {data?.directives.map((d) => (
            <Link
              key={d.id}
              href="/direttive"
              className="block rounded-lg border border-avorio-3 bg-[#fffdf8] p-3 hover:bg-avorio-2/60"
            >
              <div className="flex items-center gap-2">
                {d.pinned && <Badge tone="oro">In evidenza</Badge>}
                <p className="truncate text-sm font-semibold text-notte">{d.title}</p>
              </div>
              <p className="mt-1 text-xs muted">{truncate(d.body, 110)}</p>
              <p className="mt-1 text-[0.65rem] text-ardesia-2">{relativeTimeIt(d.created_at)}</p>
            </Link>
          ))}
        </div>
      </Card>

      {/* Box Riunioni Équipe Formativa — solo Vescovo, Rettore, Padri Spirituali, Formatori */}
      {equipeVisible && (
        <Card className="border-l-4 border-l-notte">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-notte/10 text-notte">
                <ShieldCheck size={18} />
              </span>
              <div>
                <p className="text-[0.65rem] font-bold uppercase tracking-wider text-notte">Riservato</p>
                <h2 className="font-display text-lg font-semibold leading-tight text-notte">Riunioni Équipe Formativa</h2>
              </div>
            </div>
            <Link href="/equipe" className="btn btn-ghost btn-sm">
              Apri <ArrowRight size={14} />
            </Link>
          </div>
          <div className="mt-3 space-y-2">
            {loading && <div className="skeleton h-12 w-full" />}
            {!loading && data?.equipe.length === 0 && (
              <p className="rounded-lg bg-avorio-2 px-3 py-2 text-sm muted">Nessuna riunione in programma.</p>
            )}
            {data?.equipe.map((m) => (
              <div key={m.id} className="flex items-center justify-between gap-3 rounded-lg border border-avorio-3 px-3 py-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-notte">{m.title}</p>
                  <p className="text-xs muted">
                    {formatDateIt(m.meeting_date, { withWeekday: true })} · {formatTime(m.start_time)} · {m.place}
                  </p>
                </div>
                <Badge tone={m.status === "confermata" ? "ok" : m.status === "rinviata" ? "warn" : "notte"}>
                  {EQUIPE_STATUS_LABELS[m.status]}
                </Badge>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Liturgia del giorno */}
      <Card>
        <SectionHeader
          title="Liturgia del giorno"
          icon={<BookOpen size={18} className="text-oro" />}
          action={
            <Link href="/liturgia" className="btn btn-ghost btn-sm">
              Dettagli <ArrowRight size={14} />
            </Link>
          }
        />
        {loading && <div className="skeleton h-24 w-full" />}
        {!loading && !data?.liturgy && (
          <EmptyState
            title="Liturgia non ancora pubblicata"
            description="I Padri Spirituali o il responsabile Liturgia inseriranno presto il programma di oggi."
          />
        )}
        {data?.liturgy && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              {data.liturgy.liturgical_time && <Badge tone="notte">{data.liturgy.liturgical_time}</Badge>}
              {data.liturgy.psalm_week && <Badge tone="neutral">{data.liturgy.psalm_week}</Badge>}
              {data.liturgy.celebration_color && (
                <span className="badge badge-neutral">
                  <span
                    className="h-2.5 w-2.5 rounded-full border border-black/10"
                    style={{ background: LITURGICAL_COLORS[data.liturgy.celebration_color as keyof typeof LITURGICAL_COLORS]?.hex }}
                  />
                  {LITURGICAL_COLORS[data.liturgy.celebration_color as keyof typeof LITURGICAL_COLORS]?.label}
                </span>
              )}
            </div>
            {data.liturgy.celebration && (
              <p className="font-display text-lg font-semibold text-notte">{data.liturgy.celebration}</p>
            )}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {(
                [
                  ["Lodi", data.liturgy.lodi],
                  ["Ora Media", data.liturgy.ora_media],
                  ["Vespri", data.liturgy.vespri],
                  ["Compieta", data.liturgy.compieta],
                ] as const
              ).map(([label, value]) => (
                <div key={label} className="rounded-lg bg-avorio-2 px-2.5 py-2">
                  <p className="text-[0.6rem] font-bold uppercase tracking-wider text-ardesia">{label}</p>
                  <p className="text-xs text-notte">{value ? truncate(value, 60) : "—"}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>

      {/* Orario della giornata: routine fissa + eccezioni di oggi */}
      <Card>
        <SectionHeader
          title="Orario di oggi"
          subtitle="La routine della casa, con le eventuali variazioni di questa data."
          icon={<Clock size={18} className="text-oro" />}
          action={
            <Link href="/calendario" className="text-[0.7rem] font-semibold text-amaranto hover:underline">
              Calendario
            </Link>
          }
        />
        {loading && <div className="skeleton h-16 w-full" />}
        {!loading && (data?.schedule.length ?? 0) === 0 && (
          <EmptyState
            title="Orario non ancora impostato"
            description="Il Rettore imposterà la routine settimanale dal Calendario."
          />
        )}
        <div className="space-y-1.5">
          {data?.schedule.map((e, i) => (
            <div
              key={`${e.title}-${e.start_time}-${i}`}
              className="flex items-center gap-3 rounded-lg border border-avorio-3 px-3 py-2"
            >
              <span className="w-12 shrink-0 font-mono text-sm font-semibold text-amaranto">{formatTime(e.start_time)}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-notte">{e.title}</p>
                <p className="truncate text-[0.7rem] muted">
                  {SCHEDULE_KIND_LABELS[e.kind as keyof typeof SCHEDULE_KIND_LABELS] ?? e.kind}
                  {e.place ? ` · ${e.place}` : ""}
                </p>
              </div>
              {e.source !== "griglia" && <Badge tone="warn">solo oggi</Badge>}
            </div>
          ))}
        </div>
      </Card>

      {/* Orari celebrazioni di oggi */}
      <Card>
        <SectionHeader title="Celebrazioni di oggi" icon={<Clock size={18} className="text-oro" />} />
        {loading && <div className="skeleton h-16 w-full" />}
        {!loading && (data?.times.length ?? 0) === 0 && (
          <EmptyState title="Nessun orario inserito" description="Gli orari delle celebrazioni di oggi non sono ancora stati pubblicati." />
        )}
        <div className="space-y-2">
          {data?.times.map((t) => (
            <div key={t.id} className="flex items-center gap-3 rounded-lg border border-avorio-3 px-3 py-2">
              <span className="w-14 shrink-0 font-mono text-sm font-semibold text-amaranto">{formatTime(t.time)}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-notte">{t.title || CELEBRATION_KIND_LABELS[t.kind]}</p>
                {t.place && (
                  <p className="flex items-center gap-1 text-xs muted">
                    <MapPin size={11} /> {t.place}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2">
        {/* I miei incarichi / commissioni */}
        <Card>
          <SectionHeader
            title="Le tue commissioni"
            icon={<LayoutGrid size={18} className="text-oro" />}
            action={
              <Link href="/commissioni" className="btn btn-ghost btn-sm">
                Apri
              </Link>
            }
          />
          {user && user.commissions.length === 0 && (
            <p className="text-sm muted">Non sei ancora assegnato a una commissione. Puoi aggiungerti dal profilo o chiedere al responsabile.</p>
          )}
          <div className="space-y-1.5">
            {user?.commissions.map((c) => (
              <Link
                key={c.commission_id}
                href={`/commissioni?c=${c.slug}`}
                className="flex items-center justify-between rounded-lg border border-avorio-3 px-3 py-2 text-sm hover:bg-avorio-2/60"
              >
                <span className="font-medium text-notte">{c.name}</span>
                <Badge tone={c.level === "responsabile" ? "amaranto" : "neutral"}>
                  {c.level === "responsabile" ? "Responsabile" : "Membro"}
                </Badge>
              </Link>
            ))}
          </div>
        </Card>

        {/* Eventi di oggi + avvisi */}
        <Card>
          <SectionHeader
            title="Oggi in comunità"
            icon={<CalendarDays size={18} className="text-oro" />}
            action={
              <Link href="/calendario" className="btn btn-ghost btn-sm">
                Calendario
              </Link>
            }
          />
          {loading && <div className="skeleton h-14 w-full" />}
          {!loading && (data?.todayEvents.length ?? 0) === 0 && (
            <p className="text-sm muted">Nessun evento in calendario per oggi.</p>
          )}
          <div className="space-y-1.5">
            {data?.todayEvents.map((ev) => (
              <div key={ev.id} className="rounded-lg border border-avorio-3 px-3 py-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-sm font-medium text-notte">{ev.title}</p>
                  {ev.start_time && <span className="font-mono text-xs text-ardesia">{formatTime(ev.start_time)}</span>}
                </div>
                <p className="text-xs muted">
                  {ev.commission?.name ?? "Comunità"}
                  {ev.place ? ` · ${ev.place}` : ""}
                </p>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Avvisi recenti */}
      <Card>
        <SectionHeader
          title="Avvisi recenti"
          icon={<Megaphone size={18} className="text-oro" />}
          action={
            <Link href="/comunicazione" className="btn btn-ghost btn-sm">
              Tutti
            </Link>
          }
        />
        {!loading && (data?.notices.length ?? 0) === 0 && <p className="text-sm muted">Nessun avviso pubblicato.</p>}
        <div className="space-y-2">
          {data?.notices.map((n) => (
            <div key={n.id} className="rounded-lg border border-avorio-3 px-3 py-2">
              <div className="flex items-center gap-2">
                <Badge tone={n.priority === "urgente" ? "danger" : n.priority === "importante" ? "warn" : "neutral"}>
                  {PRIORITY_LABELS[n.priority]}
                </Badge>
                <p className="truncate text-sm font-semibold text-notte">{n.title}</p>
              </div>
              <p className="mt-1 text-xs muted">{truncate(n.body, 120)}</p>
            </div>
          ))}
        </div>
      </Card>

      {/* Guida installazione */}
      <Card>
        <SectionHeader
          title="Installa Seminario 2.0 sul telefono"
          icon={<Smartphone size={18} className="text-oro" />}
        />
        <InstallGuide />
      </Card>
    </div>
  );
}

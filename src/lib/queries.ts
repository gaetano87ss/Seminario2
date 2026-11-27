import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  Assignment,
  CalendarEvent,
  CelebrationTime,
  Communication,
  CommunicationCategory,
  Commission,
  EquipeMeeting,
  ErrorLogRow,
  Group,
  GroupMessage,
  HealthRow,
  LiturgyDay,
  Notice,
  Poll,
  PollOption,
  PollVote,
  CommissionDocument,
  Profile,
  ScheduleEntry,
  ScheduleOverride,
  ScheduleTemplate,
  SpecialAssignment,
} from "./types";

/** PostgREST restituisce le relazioni come array: prende il primo elemento. */
function one<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return (value[0] as T) ?? null;
  return (value as T) ?? null;
}

/** Carica le 8 commissioni ufficiali ordinate. */
export async function fetchCommissions(supabase: SupabaseClient): Promise<Commission[]> {
  const { data, error } = await supabase.from("commissions").select("*").order("sort_order");
  if (error) throw error;
  return (data ?? []) as Commission[];
}

export async function fetchProfiles(supabase: SupabaseClient): Promise<Profile[]> {
  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("is_active", true)
    .order("last_name", { ascending: true });
  if (error) throw error;
  return (data ?? []) as Profile[];
}

export async function fetchCommissionMembers(supabase: SupabaseClient) {
  const { data, error } = await supabase
    .from("commission_members")
    .select("id, commission_id, user_id, level, created_at, profiles ( id, first_name, last_name, diocese, course_year, role, email, phone )")
    .order("created_at");
  if (error) throw error;
  // PostgREST restituisce `profiles` come array (join uno-a-molti): normalizziamo.
  return (data ?? []).map((row) => ({
    id: row.id as string,
    commission_id: row.commission_id as string,
    user_id: row.user_id as string,
    level: row.level as "membro" | "responsabile",
    created_at: row.created_at as string,
    profiles: (Array.isArray(row.profiles) ? (row.profiles[0] ?? null) : row.profiles) as Profile | null,
  }));
}

export async function fetchCommunications(
  supabase: SupabaseClient,
  category?: CommunicationCategory,
): Promise<Communication[]> {
  let query = supabase
    .from("communications")
    .select("*, author:profiles!communications_author_id_fkey ( first_name, last_name, role )")
    .order("pinned", { ascending: false })
    .order("created_at", { ascending: false });
  if (category) query = query.eq("category", category);
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []).map((row) => ({
    ...row,
    author: one(row.author),
  })) as Communication[];
}

export async function fetchEquipeMeetings(supabase: SupabaseClient): Promise<EquipeMeeting[]> {
  const { data, error } = await supabase
    .from("equipe_formativa")
    .select("*, author:profiles!equipe_formativa_created_by_fkey ( first_name, last_name, role )")
    .order("meeting_date", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((row) => ({ ...row, author: one(row.author) })) as EquipeMeeting[];
}

export async function fetchLiturgyDay(supabase: SupabaseClient, day: string): Promise<LiturgyDay | null> {
  const { data, error } = await supabase.from("liturgy_days").select("*").eq("day", day).maybeSingle();
  if (error) throw error;
  return (data as LiturgyDay) ?? null;
}

export async function fetchCelebrationTimes(supabase: SupabaseClient, day: string): Promise<CelebrationTime[]> {
  const { data, error } = await supabase
    .from("celebration_times")
    .select("*")
    .eq("day", day)
    .order("time", { ascending: true });
  if (error) throw error;
  return (data ?? []) as CelebrationTime[];
}

export async function fetchEventsRange(
  supabase: SupabaseClient,
  from: string,
  to: string,
): Promise<CalendarEvent[]> {
  const { data, error } = await supabase
    .from("events")
    .select("*, commission:commissions ( id, name, slug )")
    .gte("event_date", from)
    .lte("event_date", to)
    .order("event_date")
    .order("start_time", { ascending: true, nullsFirst: true });
  if (error) throw error;
  return (data ?? []).map((row) => ({ ...row, commission: one(row.commission) })) as CalendarEvent[];
}

export async function fetchAssignments(supabase: SupabaseClient): Promise<Assignment[]> {
  const { data, error } = await supabase
    .from("assignments")
    .select("*, commission:commissions ( id, name ), assignee:profiles!assignments_assignee_id_fkey ( id, first_name, last_name )")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((row) => ({
    ...row,
    assignee: one(row.assignee),
    commission: one(row.commission),
  })) as Assignment[];
}

export async function fetchGroups(supabase: SupabaseClient): Promise<Group[]> {
  const { data, error } = await supabase.from("groups").select("*").order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as Group[];
}

export async function fetchGroupMessages(supabase: SupabaseClient, groupId: string): Promise<GroupMessage[]> {
  const { data, error } = await supabase
    .from("group_messages")
    .select("*, author:profiles!group_messages_author_id_fkey ( id, first_name, last_name )")
    .eq("group_id", groupId)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data ?? []).map((row) => ({ ...row, author: one(row.author) })) as GroupMessage[];
}

export async function fetchNotices(supabase: SupabaseClient): Promise<Notice[]> {
  const { data, error } = await supabase
    .from("notices")
    .select(
      "*, author:profiles!notices_created_by_fkey ( first_name, last_name ), commission:commissions ( name ), reads:notice_reads ( count )",
    )
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((row) => ({
    ...row,
    author: one(row.author),
    commission: one(row.commission as { name: string } | { name: string }[] | null),
    reads: (row.reads as Array<{ count: number }> | undefined) ?? [{ count: 0 }],
  })) as Notice[];
}

export async function fetchPolls(supabase: SupabaseClient): Promise<Poll[]> {
  const { data, error } = await supabase
    .from("polls")
    // Nomi di chiave esterni espliciti: senza, PostgREST non sa quale relazione usare
    // (polls -> profiles ha una sola FK, ma la sintassi resta ambigua con gli alias).
    .select(
      "*, options:poll_options!poll_options_poll_id_fkey ( * ), votes:poll_votes!poll_votes_poll_id_fkey ( * )",
    )
    .order("created_at", { ascending: false });
  if (error) throw error;
  const rows = (data ?? []) as Array<Poll & { options: PollOption[]; votes: PollVote[] }>;
  if (rows.length === 0) return [];

  // Conteggi e partecipanti arrivano dalle RPC: sono gli unici dati leggibili
  // anche per un sondaggio anonimo (il dettaglio dei voti resta riservato).
  const stats = await Promise.all(
    rows.map(async (p) => {
      const [countsRes, partRes] = await Promise.all([
        supabase.rpc("conteggi_sondaggio", { p_poll_id: p.id }),
        supabase.rpc("partecipanti_sondaggio", { p_poll_id: p.id }),
      ]);
      const counts: Record<string, number> = {};
      if (!countsRes.error) {
        for (const r of (countsRes.data ?? []) as Array<{ option_id: string; voti: number | string }>) {
          counts[r.option_id] = Number(r.voti) || 0;
        }
      }
      const participants = partRes.error ? 0 : Number(partRes.data) || 0;
      return { counts, participants };
    }),
  );

  return rows.map((p, i) => ({
    ...p,
    options: [...(p.options ?? [])].sort((a, b) => a.sort_order - b.sort_order),
    votes: p.votes ?? [],
    counts: stats[i].counts,
    participants: stats[i].participants,
  }));
}

export async function fetchSettingsKeys(supabase: SupabaseClient) {
  const { data, error } = await supabase.from("app_settings").select("key, updated_at, updated_by");
  if (error) throw error;
  return data ?? [];
}

export async function fetchHealth(supabase: SupabaseClient): Promise<HealthRow[]> {
  const { data, error } = await supabase
    .from("system_health")
    .select("*")
    .order("checked_at", { ascending: false })
    .limit(10);
  if (error) throw error;
  return (data ?? []) as HealthRow[];
}

export async function fetchErrorLogs(supabase: SupabaseClient): Promise<ErrorLogRow[]> {
  const { data, error } = await supabase
    .from("error_logs")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw error;
  return (data ?? []) as ErrorLogRow[];
}

/** Incarichi trasversali (es. Cucù) con il responsabile, se assegnato. */
export async function fetchSpecialAssignments(supabase: SupabaseClient): Promise<SpecialAssignment[]> {
  const { data, error } = await supabase
    .from("special_assignments")
    .select("key, label, description, user_id, updated_at, profiles ( id, first_name, last_name, diocese, course_year, role, email, phone )")
    .order("label");
  if (error) throw error;
  return (data ?? []).map((row) => ({
    key: row.key as string,
    label: row.label as string,
    description: (row.description as string | null) ?? null,
    user_id: (row.user_id as string | null) ?? null,
    updated_at: row.updated_at as string,
    profiles: one(row.profiles as Profile | Profile[] | null),
  }));
}

/** Assegna (o toglie, con user_id null) un incarico speciale. */
export async function setSpecialAssignee(
  supabase: SupabaseClient,
  key: string,
  userId: string | null,
): Promise<void> {
  const { error } = await supabase
    .from("special_assignments")
    .update({ user_id: userId, updated_at: new Date().toISOString() })
    .eq("key", key);
  if (error) throw error;
}

/** Routine fissa della settimana (una riga per appuntamento). */
export async function fetchScheduleTemplates(supabase: SupabaseClient): Promise<ScheduleTemplate[]> {
  const { data, error } = await supabase
    .from("schedule_templates")
    .select("*")
    .eq("is_active", true)
    .order("weekday")
    .order("start_time");
  if (error) throw error;
  return (data ?? []) as ScheduleTemplate[];
}

/** Orario effettivo (griglia + eccezioni) per un intervallo di giorni. */
export async function fetchEffectiveSchedule(
  supabase: SupabaseClient,
  from: string,
  to: string,
): Promise<ScheduleEntry[]> {
  const { data, error } = await supabase.rpc("orario_effettivo", { p_from: from, p_to: to });
  if (error) throw error;
  return (data ?? []) as ScheduleEntry[];
}

/** Eccezioni datate presenti in un intervallo (per mostrarle e annullarle). */
export async function fetchScheduleOverrides(
  supabase: SupabaseClient,
  from: string,
  to: string,
): Promise<ScheduleOverride[]> {
  const { data, error } = await supabase
    .from("schedule_overrides")
    .select("*")
    .gte("day", from)
    .lte("day", to)
    .order("day");
  if (error) throw error;
  return (data ?? []) as ScheduleOverride[];
}

/** Salva in blocco la giornata tipo di un giorno della settimana (solo Rettore). */
export async function saveScheduleDay(
  supabase: SupabaseClient,
  weekday: number,
  items: Array<{
    title: string;
    kind: string;
    start_time: string;
    end_time?: string | null;
    place?: string | null;
    notes?: string | null;
  }>,
): Promise<number> {
  const { data, error } = await supabase.rpc("imposta_giorno_orario", { p_weekday: weekday, p_items: items });
  if (error) throw error;
  return Number(data) || 0;
}

/** Documenti caricati dalle commissioni (o generali, con commission_id nullo). */
export async function fetchCommissionDocuments(supabase: SupabaseClient): Promise<CommissionDocument[]> {
  const { data, error } = await supabase
    .from("commission_documents")
    .select(
      "*, profiles!commission_documents_uploaded_by_fkey ( id, first_name, last_name, diocese, course_year, role, email, phone )",
    )
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((row) => ({
    ...row,
    profiles: one(row.profiles as Profile | Profile[] | null),
  })) as CommissionDocument[];
}

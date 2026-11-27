// Tipi condivisi di Seminario 2.0

export type UserRole =
  | "seminarista"
  | "seminarista_sviluppatore"
  | "formatore"
  | "padre_spirituale"
  | "rettore"
  | "vescovo";

export type CommissionLevel = "membro" | "responsabile";

export type Priority = "normale" | "importante" | "urgente";

export type EquipeStatus = "programmata" | "confermata" | "rinviata" | "conclusa" | "annullata";

export type EventKind = "comunitario" | "accademico" | "liturgico" | "commissione" | "formazione" | "altro";

export type AssignmentStatus = "da_fare" | "in_corso" | "completato";

export type CommunicationCategory = "rettore" | "padri_spirituali" | "formatore";

export type CelebrationKind = "s_messa" | "adorazione" | "rosario" | "meditazione" | "confessioni" | "altro";

export interface Profile {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  diocese: string;
  course_year: string | null;
  role: UserRole;
  phone: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Commission {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  sort_order: number;
}

export interface CommissionMember {
  id: string;
  commission_id: string;
  user_id: string;
  level: CommissionLevel;
  created_at: string;
  profile?: Profile | null;
}

export interface Communication {
  id: string;
  category: CommunicationCategory;
  title: string;
  body: string;
  priority: Priority;
  pinned: boolean;
  archived: boolean;
  author_id: string;
  created_at: string;
  updated_at: string;
  author?: Pick<Profile, "first_name" | "last_name" | "role"> | null;
}

export interface EquipeMeeting {
  id: string;
  title: string;
  meeting_date: string;
  start_time: string;
  end_time: string | null;
  place: string;
  agenda: string | null;
  notes: string | null;
  status: EquipeStatus;
  created_by: string;
  created_at: string;
  updated_at: string;
  author?: Pick<Profile, "first_name" | "last_name" | "role"> | null;
}

export interface LiturgyDay {
  id: string;
  day: string;
  liturgical_time: string | null;
  psalm_week: string | null;
  celebration: string | null;
  celebration_color: string | null;
  lodi: string | null;
  ora_media: string | null;
  vespri: string | null;
  compieta: string | null;
  notes: string | null;
  extra_events: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface CelebrationTime {
  id: string;
  day: string;
  kind: CelebrationKind;
  title: string | null;
  time: string;
  place: string | null;
  notes: string | null;
  created_by: string | null;
  created_at: string;
}

export interface CalendarEvent {
  id: string;
  title: string;
  description: string | null;
  event_date: string;
  start_time: string | null;
  end_time: string | null;
  place: string | null;
  kind: EventKind;
  commission_id: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  commission?: Pick<Commission, "id" | "name" | "slug"> | null;
}

export interface Assignment {
  id: string;
  title: string;
  description: string | null;
  commission_id: string | null;
  assignee_id: string | null;
  due_date: string | null;
  status: AssignmentStatus;
  created_by: string;
  created_at: string;
  updated_at: string;
  commission?: Pick<Commission, "id" | "name"> | null;
  assignee?: Pick<Profile, "id" | "first_name" | "last_name"> | null;
}

export interface Group {
  id: string;
  name: string;
  description: string | null;
  kind: "commissione" | "anno" | "tematico";
  commission_id: string | null;
  course_year: string | null;
  created_by: string;
  created_at: string;
}

export interface GroupMessage {
  id: string;
  group_id: string;
  author_id: string;
  body: string;
  created_at: string;
  author?: Pick<Profile, "id" | "first_name" | "last_name"> | null;
}

export interface Notice {
  id: string;
  title: string;
  body: string;
  priority: Priority;
  attachment_url: string | null;
  group_id: string | null;
  commission_id: string | null;
  created_by: string;
  created_at: string;
  author?: Pick<Profile, "first_name" | "last_name"> | null;
  commission?: { name: string } | null;
  reads?: { count: number }[];
}

export interface Poll {
  id: string;
  question: string;
  description: string | null;
  multiple_choice: boolean;
  anonymous: boolean;
  closes_at: string | null;
  created_by: string;
  created_at: string;
  options: PollOption[];
  /** Voti leggibili: per i sondaggi anonimi contiene solo i propri. */
  votes: PollVote[];
  /** Conteggio per opzione (leggibile sempre, anche se anonimo). */
  counts: Record<string, number>;
  /** Partecipanti distinti. */
  participants: number;
}

export interface PollOption {
  id: string;
  poll_id: string;
  label: string;
  sort_order: number;
}

export interface PollVote {
  id: string;
  poll_id: string;
  option_id: string;
  user_id: string;
  created_at: string;
}

export interface AppSettingsRow {
  key: string;
  updated_at: string;
  updated_by: string | null;
}

export interface HealthRow {
  id: number;
  checked_at: string;
  source: string;
  status: string;
  detail: Record<string, unknown> | null;
}

export interface ErrorLogRow {
  id: number;
  message: string;
  context: Record<string, unknown> | null;
  user_id: string | null;
  created_at: string;
}

/** Dati aggregati dell'utente autenticato, caricati una sola volta per sessione. */
export interface SessionUser {
  profile: Profile;
  commissions: Array<{ commission_id: string; level: CommissionLevel; slug: string; name: string }>;
}

export interface RegistrationPayload {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  diocese: string;
  courseYear: string;
  role: UserRole;
  rolePassword: string;
  commissions: Array<{ slug: string; level: CommissionLevel }>;
  special?: Record<string, boolean>;
}

/** Documento caricato da una commissione (PDF, foglio di calcolo, immagine). */
export interface CommissionDocument {
  id: string;
  title: string;
  description: string | null;
  commission_id: string | null;
  file_url: string;
  file_path: string;
  file_name: string;
  file_size: number | null;
  mime_type: string | null;
  uploaded_by: string | null;
  created_at: string;
  profiles?: Profile | null;
}

/** Routine fissa settimanale (weekday 1 = lunedì ... 7 = domenica). */
export interface ScheduleTemplate {
  id: string;
  weekday: number;
  title: string;
  kind: string;
  start_time: string;
  end_time: string | null;
  place: string | null;
  notes: string | null;
  sort_order: number;
  is_active: boolean;
}

/** Eccezione datata alla routine. */
export interface ScheduleOverride {
  id: string;
  day: string;
  template_id: string | null;
  action: "override" | "extra" | "canceled";
  title: string | null;
  kind: string | null;
  start_time: string | null;
  end_time: string | null;
  place: string | null;
  notes: string | null;
}

/** Riga dell'orario effettivo di un giorno (griglia + eccezioni). */
export interface ScheduleEntry {
  day: string;
  title: string;
  kind: string;
  start_time: string;
  end_time: string | null;
  place: string | null;
  notes: string | null;
  source: "griglia" | "modificato" | "aggiunto";
  template_id: string | null;
  override_id: string | null;
}

/** Incarico trasversale (es. Cucù), assegnato in registrazione. */
export interface SpecialAssignment {
  key: string;
  label: string;
  description: string | null;
  user_id: string | null;
  updated_at: string;
  profiles?: Profile | null;
}

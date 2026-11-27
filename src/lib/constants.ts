import type { CommissionLevel, UserRole } from "./types";

export const APP_NAME = "Seminario 2.0";
export const APP_INSTITUTION = "Seminario Interdiocesano Regina Apostolorum";
export const APP_SHORT_INSTITUTION = "Regina Apostolorum";
export const APP_AUTHOR = "Gaetano Capuano";
export const APP_CREDIT = "Seminario 2.0 — Ideazione e Sviluppo Software a cura di Gaetano Capuano";
export const APP_VERSION = "2.0.0";

/** Ruoli che richiedono una password di ruolo alla registrazione. */
export const ROLE_PASSWORD_LABELS: Partial<Record<UserRole, string>> = {
  vescovo: "Password Vescovi",
  rettore: "Password Rettore",
  formatore: "Password Formatore",
  padre_spirituale: "Password Padri Spirituali",
  seminarista_sviluppatore: "Password Sviluppatore",
};

export const ROLE_LABELS: Record<UserRole, string> = {
  seminarista: "Seminarista",
  seminarista_sviluppatore: "Seminarista e Sviluppatore",
  formatore: "Formatore",
  padre_spirituale: "Padre Spirituale",
  rettore: "Rettore",
  vescovo: "Vescovo",
};

export const ROLE_DESCRIPTIONS: Record<UserRole, string> = {
  seminarista: "Percorso formativo: incarichi, commissioni, liturgia e comunicazioni.",
  seminarista_sviluppatore:
    "Seminarista con accesso all'area diagnostica riservata dello sviluppatore.",
  formatore: "Accompagnamento formativo, comunicazioni e riunioni dell'Équipe Formativa.",
  padre_spirituale: "Accompagnamento spirituale, comunicazioni spirituali ed Équipe Formativa.",
  rettore: "Governo della comunità: direttive, utenti, Équipe Formativa e password Rettore.",
  vescovo: "Incarichi della comunità ed Équipe Formativa: indire, modificare, comunicare.",
};

export const EQUIPE_ROLES: UserRole[] = ["vescovo", "rettore", "padre_spirituale", "formatore"];
export const EQUIPE_MANAGER_ROLES: UserRole[] = ["vescovo", "rettore"];

export const COURSE_YEARS = [
  "Propedeutico",
  "1° Anno",
  "2° Anno",
  "3° Anno",
  "4° Anno",
  "5° Anno",
  "6° Anno",
  "Diaconi",
] as const;

export const DIOCESI_SUGGERITE = [
  "Catania",
  "Acireale",
  "Caltagirone",
  "Messina-Lipari-Santa Lucia del Mela",
  "Nicosia",
  "Piazza Armerina",
  "Ragusa",
  "Siracusa",
] as const;

export const COMMISSION_SLUGS = [
  "sacrestia",
  "liturgia",
  "aree-comuni",
  "lavanderia",
  "cucina",
  "tempo-libero-cultura",
  "mezzi-trasporto",
  "musica-canto",
] as const;

export type CommissionSlug = (typeof COMMISSION_SLUGS)[number];

export const PRIORITY_LABELS = {
  normale: "Normale",
  importante: "Importante",
  urgente: "Urgente",
} as const;

export const EQUIPE_STATUS_LABELS = {
  programmata: "Programmata",
  confermata: "Confermata",
  rinviata: "Rinviata",
  conclusa: "Conclusa",
  annullata: "Annullata",
} as const;

export const EVENT_KIND_LABELS = {
  comunitario: "Comunitario",
  accademico: "Accademico",
  liturgico: "Liturgico",
  commissione: "Commissione",
  formazione: "Formazione",
  altro: "Altro",
} as const;

/** Tipologie della routine settimanale (più strette di EVENT_KIND_LABELS). */
export const SCHEDULE_KIND_LABELS = {
  liturgico: "Liturgico",
  comunitario: "Comunitario",
  accademico: "Accademico",
  formazione: "Formazione",
  altro: "Altro",
} as const;

/** Giorni della settimana come li usa il database (1 = lunedì ... 7 = domenica). */
export const WEEKDAYS: Array<{ value: number; label: string; short: string }> = [
  { value: 1, label: "Lunedì", short: "Lun" },
  { value: 2, label: "Martedì", short: "Mar" },
  { value: 3, label: "Mercoledì", short: "Mer" },
  { value: 4, label: "Giovedì", short: "Gio" },
  { value: 5, label: "Venerdì", short: "Ven" },
  { value: 6, label: "Sabato", short: "Sab" },
  { value: 7, label: "Domenica", short: "Dom" },
];

export const ASSIGNMENT_STATUS_LABELS = {
  da_fare: "Da fare",
  in_corso: "In corso",
  completato: "Completato",
} as const;

export const CELEBRATION_KIND_LABELS = {
  s_messa: "S. Messa",
  adorazione: "Adorazione Eucaristica",
  rosario: "Rosario",
  meditazione: "Meditazione",
  confessioni: "Confessioni",
  altro: "Altro",
} as const;

export const LEVEL_LABELS: Record<CommissionLevel, string> = {
  membro: "Membro",
  responsabile: "Responsabile",
};

export const LITURGICAL_COLORS = {
  bianco: { label: "Bianco", hex: "#f5f1e6" },
  rosso: { label: "Rosso", hex: "#9d2b26" },
  verde: { label: "Verde", hex: "#3f6b4a" },
  viola: { label: "Viola", hex: "#5b3a72" },
  rosa: { label: "Rosa", hex: "#c98a9c" },
  nero: { label: "Nero", hex: "#2b2b2b" },
} as const;

export const DIOCESE_FALLBACK = DIOCESI_SUGGERITE[0];

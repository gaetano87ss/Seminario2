// Utility comuni (date in italiano, formattazione, classi CSS)

export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

const GIORNI = ["Domenica", "Lunedì", "Martedì", "Mercoledì", "Giovedì", "Venerdì", "Sabato"];
const MESI = [
  "gennaio",
  "febbraio",
  "marzo",
  "aprile",
  "maggio",
  "giugno",
  "luglio",
  "agosto",
  "settembre",
  "ottobre",
  "novembre",
  "dicembre",
];

/** Data locale nel formato ISO `YYYY-MM-DD` (mai in UTC, per non sfasare il giorno). */
export function toISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

export function todayISO(): string {
  return toISODate(new Date());
}

export function formatDateIt(iso: string | null | undefined, opts: { withWeekday?: boolean } = {}): string {
  if (!iso) return "—";
  const date = parseISODate(iso.slice(0, 10));
  const base = `${date.getDate()} ${MESI[date.getMonth()]} ${date.getFullYear()}`;
  return opts.withWeekday ? `${GIORNI[date.getDay()]} ${base}` : base;
}

export function weekdayIt(iso: string): string {
  return GIORNI[parseISODate(iso.slice(0, 10)).getDay()];
}

export function formatTime(hhmmss: string | null | undefined): string {
  if (!hhmmss) return "";
  return hhmmss.slice(0, 5);
}

export function formatDateTimeIt(isoTs: string | null | undefined): string {
  if (!isoTs) return "—";
  const d = new Date(isoTs);
  if (Number.isNaN(d.getTime())) return "—";
  return `${d.getDate()} ${MESI[d.getMonth()]} ${d.getFullYear()}, ${String(d.getHours()).padStart(2, "0")}:${String(
    d.getMinutes(),
  ).padStart(2, "0")}`;
}

export function relativeTimeIt(isoTs: string | null | undefined): string {
  if (!isoTs) return "";
  const then = new Date(isoTs).getTime();
  if (Number.isNaN(then)) return "";
  const diffMin = Math.round((then - Date.now()) / 60000);
  const abs = Math.abs(diffMin);
  if (abs < 1) return "adesso";
  const fmt = (n: number, unit: string) => (diffMin < 0 ? `${n} ${unit} fa` : `tra ${n} ${unit}`);
  if (abs < 60) return fmt(abs, abs === 1 ? "minuto" : "minuti");
  if (abs < 60 * 24) {
    const h = Math.round(abs / 60);
    return fmt(h, h === 1 ? "ora" : "ore");
  }
  const g = Math.round(abs / (60 * 24));
  return fmt(g, g === 1 ? "giorno" : "giorni");
}

/** Lunedì della settimana che contiene `date`. */
export function startOfWeek(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = d.getDay(); // 0 = domenica
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

export function addDays(date: Date, days: number): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  d.setDate(d.getDate() + days);
  return d;
}

export function weekDays(monday: Date): string[] {
  return Array.from({ length: 7 }, (_, i) => toISODate(addDays(monday, i)));
}

export function initials(first?: string | null, last?: string | null): string {
  return `${(first ?? "").trim().charAt(0)}${(last ?? "").trim().charAt(0)}`.toUpperCase() || "?";
}

export function fullName(p?: { first_name?: string | null; last_name?: string | null } | null): string {
  if (!p) return "Utente";
  return `${p.first_name ?? ""} ${p.last_name ?? ""}`.trim() || "Utente";
}

/** Messaggio d'errore leggibile, in italiano, anche per errori Supabase/PostgREST. */
export function errorMessage(error: unknown): string {
  if (!error) return "Errore sconosciuto.";
  if (typeof error === "string") return error;
  const anyErr = error as { message?: string; details?: string; hint?: string; code?: string };
  let msg = anyErr.message ?? "Errore imprevisto.";
  if (anyErr.code === "PGRST116") msg = "Elemento non trovato.";
  if (msg.includes("Failed to fetch") || msg.includes("NetworkError")) {
    return "Connessione assente: controlla la rete e riprova.";
  }
  if (msg.includes("duplicate key")) msg = "Questo elemento esiste già.";
  return msg;
}

/** Formatta il messaggio restituito dalle funzioni RPC (che arriva con prefisso). */
export function rpcError(error: unknown): string {
  const raw = errorMessage(error);
  // PostgREST restituisce "message" con il testo dell'eccezione
  return raw.replace(/^.*exception:\s*/i, "").replace(/^ERROR:\s*/i, "");
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

export function passwordScore(pw: string): { score: number; label: string } {
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  const labels = ["Molto debole", "Debole", "Sufficiente", "Buona", "Forte", "Ottima"];
  return { score, label: labels[Math.min(score, labels.length - 1)] };
}

export function truncate(text: string, n = 160): string {
  if (text.length <= n) return text;
  return `${text.slice(0, n).trimEnd()}…`;
}

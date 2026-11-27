import type { CommissionLevel, UserRole } from "./types";
import { EQUIPE_ROLES, ROLE_LABELS } from "./constants";

export function roleLabel(role: UserRole | string | null | undefined): string {
  if (!role) return "—";
  return ROLE_LABELS[role as UserRole] ?? String(role);
}

/** Un utente appartiene all'Équipe Formativa (Vescovo, Rettore, Padri Spirituali, Formatori). */
export function isEquipeMember(role: UserRole | null | undefined): boolean {
  return !!role && EQUIPE_ROLES.includes(role);
}

/** Solo Rettore e Vescovo possono indire o modificare le riunioni d'équipe. */
export function canManageEquipe(role: UserRole | null | undefined): boolean {
  return role === "rettore" || role === "vescovo";
}

/** Solo il Rettore elimina gli utenti. */
export function canDeleteUsers(role: UserRole | null | undefined): boolean {
  return role === "rettore";
}

export function canPublishCategory(role: UserRole | null | undefined, category: string): boolean {
  if (category === "rettore") return role === "rettore";
  if (category === "padri_spirituali") return role === "padre_spirituale" || role === "rettore";
  if (category === "formatore") return role === "formatore" || role === "rettore";
  return false;
}

export function canManageLiturgy(
  role: UserRole | null | undefined,
  commissions: Array<{ slug: string; level: CommissionLevel }> = [],
): boolean {
  if (role === "rettore" || role === "padre_spirituale" || role === "formatore") return true;
  return commissions.some((c) => c.slug === "liturgia" && c.level === "responsabile");
}

export function canManageCommission(
  role: UserRole | null | undefined,
  commissions: Array<{ slug: string }>,
  slug: string,
): boolean {
  if (role === "rettore") return true;
  return commissions.some((c) => c.slug === slug);
}

export function canManageCommunityEvents(role: UserRole | null | undefined): boolean {
  return role === "rettore" || role === "formatore" || role === "padre_spirituale";
}

/** Ogni utente autenticato può creare un sondaggio; ognuno gestisce i propri. */
export function canCreatePolls(role: UserRole | null | undefined): boolean {
  return !!role;
}

export function isDeveloper(role: UserRole | null | undefined): boolean {
  return role === "seminarista_sviluppatore";
}

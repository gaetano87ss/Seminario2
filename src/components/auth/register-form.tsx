"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, Eye, EyeOff, KeyRound, ShieldCheck, UserPlus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Alert, Field, Select, TextInput } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import {
  COMMISSION_SLUGS,
  COURSE_YEARS,
  DIOCESI_SUGGERITE,
  ROLE_DESCRIPTIONS,
  ROLE_LABELS,
  ROLE_PASSWORD_LABELS,
} from "@/lib/constants";
import type { CommissionLevel, UserRole } from "@/lib/types";
import { cn, isValidEmail, passwordScore, rpcError } from "@/lib/utils";

const COMMISSION_NAMES: Record<string, string> = {
  sacrestia: "Sacrestia",
  liturgia: "Liturgia",
  "aree-comuni": "Aree Comuni",
  lavanderia: "Lavanderia",
  cucina: "Cucina",
  "tempo-libero-cultura": "Organizzazione Tempo Libero e Cultura",
  "mezzi-trasporto": "Mezzi di Trasporto",
  "musica-canto": "Musica e Canto",
};

const ROLE_ORDER: UserRole[] = [
  "seminarista",
  "seminarista_sviluppatore",
  "formatore",
  "padre_spirituale",
  "rettore",
  "vescovo",
];

const NO_COMMISSION_ROLES: UserRole[] = ["vescovo", "rettore"];

export function RegisterForm() {
  const router = useRouter();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [diocese, setDiocese] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [courseYear, setCourseYear] = useState<string>("");
  const [role, setRole] = useState<UserRole | "">("");
  const [rolePassword, setRolePassword] = useState("");
  const [showRolePw, setShowRolePw] = useState(false);
  const [commissions, setCommissions] = useState<Record<string, CommissionLevel>>({});

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cucu, setCucu] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const rolePasswordLabel = role ? ROLE_PASSWORD_LABELS[role] : undefined;
  const showCommissions = role !== "" && !NO_COMMISSION_ROLES.includes(role as UserRole);
  const showCourseYear = role === "seminarista" || role === "seminarista_sviluppatore";
  const pwStrength = useMemo(() => passwordScore(password), [password]);

  function toggleCommission(slug: string) {
    setCommissions((prev) => {
      const next = { ...prev };
      if (next[slug]) delete next[slug];
      else next[slug] = "membro";
      return next;
    });
  }

  function setLevel(slug: string, level: CommissionLevel) {
    setCommissions((prev) => ({ ...prev, [slug]: level }));
  }

  function validate(): boolean {
    const errs: Record<string, string> = {};
    if (!firstName.trim()) errs.firstName = "Il nome è obbligatorio.";
    if (!lastName.trim()) errs.lastName = "Il cognome è obbligatorio.";
    if (!diocese.trim()) errs.diocese = "Indica la diocesi di appartenenza.";
    if (!isValidEmail(email)) errs.email = "Email non valida.";
    if (password.length < 8) errs.password = "La password deve avere almeno 8 caratteri.";
    if (confirm !== password) errs.confirm = "Le due password non coincidono.";
    if (!role) errs.role = "Seleziona il tuo ruolo.";
    if (showCourseYear && !courseYear) errs.courseYear = "Seleziona l'anno di corso.";
    if (rolePasswordLabel && !rolePassword) errs.rolePassword = "La password di ruolo è obbligatoria.";
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!validate()) return;

    const supabase = createClient();
    setLoading(true);
    try {
      const payload = {
        p_email: email.trim().toLowerCase(),
        p_password: password,
        p_first_name: firstName.trim(),
        p_last_name: lastName.trim(),
        p_diocese: diocese.trim(),
        p_course_year: showCourseYear ? courseYear : "",
        p_role: role as UserRole,
        p_role_password: rolePasswordLabel ? rolePassword : "",
        p_commissions: Object.entries(commissions).map(([slug, level]) => ({ slug, level })),
        p_special: cucu ? { cucu: true } : {},
      };

      const { error: rpcErr } = await supabase.rpc("registra_utente", payload);
      if (rpcErr) throw new Error(rpcError(rpcErr));

      // Accesso immediato con le credenziali appena create
      const { error: signErr } = await supabase.auth.signInWithPassword({
        email: payload.p_email,
        password,
      });
      if (signErr) {
        router.replace("/login?registered=1");
        return;
      }
      router.replace("/dashboard");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registrazione non riuscita.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      {error && <Alert tone="danger">{error}</Alert>}

      <fieldset className="space-y-4">
        <legend className="mb-1 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-oro">
          <UserPlus size={14} /> Dati personali
        </legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Nome" htmlFor="firstName" required error={fieldErrors.firstName}>
            <TextInput
              id="firstName"
              autoComplete="given-name"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              placeholder="Gaetano"
            />
          </Field>
          <Field label="Cognome" htmlFor="lastName" required error={fieldErrors.lastName}>
            <TextInput
              id="lastName"
              autoComplete="family-name"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              placeholder="Capuano"
            />
          </Field>
        </div>

        <Field label="Diocesi" htmlFor="diocese" required error={fieldErrors.diocese} hint="Contesto interdiocesano di provenienza.">
          <TextInput
            id="diocese"
            list="diocesi-list"
            value={diocese}
            onChange={(e) => setDiocese(e.target.value)}
            placeholder="Es. Catania"
          />
          <datalist id="diocesi-list">
            {DIOCESI_SUGGERITE.map((d) => (
              <option key={d} value={d} />
            ))}
          </datalist>
        </Field>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Email" htmlFor="email" required error={fieldErrors.email}>
            <TextInput
              id="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nome.cognome@diocesi.it"
            />
          </Field>
          {showCourseYear ? (
            <Field label="Anno di corso" htmlFor="courseYear" required error={fieldErrors.courseYear}>
              <Select id="courseYear" value={courseYear} onChange={(e) => setCourseYear(e.target.value)}>
                <option value="">Seleziona…</option>
                {COURSE_YEARS.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </Select>
            </Field>
          ) : (
            <div className="hidden sm:block" />
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Password account" htmlFor="password" required error={fieldErrors.password}>
            <div className="relative">
              <TextInput
                id="password"
                type={showPw ? "text" : "password"}
                autoComplete="new-password"
                className="pr-11"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimo 8 caratteri"
              />
              <button
                type="button"
                onClick={() => setShowPw((v) => !v)}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-ardesia hover:bg-avorio-2"
                aria-label={showPw ? "Nascondi password" : "Mostra password"}
              >
                {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            {password && (
              <div className="mt-1.5 flex items-center gap-2">
                <div className="h-1 flex-1 overflow-hidden rounded-full bg-avorio-3">
                  <div
                    className={cn(
                      "h-full transition-all",
                      pwStrength.score <= 2 ? "bg-danger" : pwStrength.score === 3 ? "bg-warn" : "bg-ok",
                    )}
                    style={{ width: `${(pwStrength.score / 5) * 100}%` }}
                  />
                </div>
                <span className="text-[0.65rem] font-semibold text-ardesia">{pwStrength.label}</span>
              </div>
            )}
          </Field>
          <Field label="Conferma password" htmlFor="confirm" required error={fieldErrors.confirm}>
            <TextInput
              id="confirm"
              type={showPw ? "text" : "password"}
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="Ripeti la password"
            />
          </Field>
        </div>
      </fieldset>

      <fieldset className="space-y-4 border-t border-avorio-3 pt-4">
        <legend className="mb-1 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-oro">
          <ShieldCheck size={14} /> Ruolo nella comunità
        </legend>

        <Field label="Ruolo" htmlFor="role" required error={fieldErrors.role}>
          <Select
            id="role"
            value={role}
            onChange={(e) => {
              setRole(e.target.value as UserRole | "");
              setRolePassword("");
              setFieldErrors((p) => ({ ...p, role: "", rolePassword: "" }));
            }}
          >
            <option value="">Seleziona il tuo ruolo…</option>
            {ROLE_ORDER.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </Select>
        </Field>

        {role && <p className="rounded-lg bg-avorio-2 px-3 py-2 text-xs muted">{ROLE_DESCRIPTIONS[role as UserRole]}</p>}

        {rolePasswordLabel && (
          <div className="fade-up rounded-xl border border-oro/40 bg-oro-3/40 p-3">
            <Field
              label={rolePasswordLabel}
              htmlFor="rolePassword"
              required
              error={fieldErrors.rolePassword}
              hint="Verificata sul server: non viene mai salvata né esposta nel browser."
            >
              <div className="relative">
                <KeyRound size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-oro" />
                <TextInput
                  id="rolePassword"
                  type={showRolePw ? "text" : "password"}
                  autoComplete="off"
                  className="pl-9 pr-11"
                  value={rolePassword}
                  onChange={(e) => setRolePassword(e.target.value)}
                  placeholder="Inserisci la password del ruolo"
                />
                <button
                  type="button"
                  onClick={() => setShowRolePw((v) => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-ardesia hover:bg-avorio-2"
                  aria-label={showRolePw ? "Nascondi password di ruolo" : "Mostra password di ruolo"}
                >
                  {showRolePw ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </Field>
          </div>
        )}

        {showCommissions && (
          <div className="space-y-2">
            <p className="label mb-1">Commissioni (opzionali)</p>
            <p className="-mt-1 mb-2 text-xs muted">
              Seleziona le commissioni a cui appartieni e indica se sei <strong>Membro</strong> o{" "}
              <strong>Responsabile</strong>: compariranno subito nell&apos;elenco della commissione.
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {COMMISSION_SLUGS.map((slug) => {
                const active = !!commissions[slug];
                return (
                  <div
                    key={slug}
                    className={cn(
                      "rounded-xl border p-2.5 transition",
                      active ? "border-notte bg-avorio-2/60" : "border-avorio-3 bg-[#fffdf8]",
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => toggleCommission(slug)}
                      className="flex w-full items-center justify-between gap-2 text-left"
                      aria-pressed={active}
                    >
                      <span className="text-sm font-semibold text-notte">{COMMISSION_NAMES[slug]}</span>
                      <span
                        className={cn(
                          "flex h-5 w-5 items-center justify-center rounded-full border",
                          active ? "border-notte bg-notte text-white" : "border-ardesia-2/50",
                        )}
                      >
                        {active && <Check size={12} />}
                      </span>
                    </button>
                    {active && (
                      <div className="mt-2 flex gap-1.5">
                        {(["membro", "responsabile"] as CommissionLevel[]).map((lvl) => (
                          <button
                            key={lvl}
                            type="button"
                            onClick={() => setLevel(slug, lvl)}
                            className={cn(
                              "rounded-full border px-2.5 py-0.5 text-[0.7rem] font-semibold capitalize",
                              commissions[slug] === lvl
                                ? lvl === "responsabile"
                                  ? "border-amaranto bg-amaranto text-white"
                                  : "border-notte bg-notte text-white"
                                : "border-avorio-3 text-ardesia",
                            )}
                          >
                            {lvl}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {showCommissions && (
          <div className="rounded-xl border border-oro/40 bg-oro-3/40 p-3">
            <button
              type="button"
              onClick={() => setCucu((v) => !v)}
              className="flex w-full items-start justify-between gap-3 text-left"
              aria-pressed={cucu}
            >
              <span>
                <span className="block text-sm font-semibold text-notte">Cucù</span>
                <span className="mt-0.5 block text-xs muted">
                  Ricorda ogni mattina, su WhatsApp, compleanni e anniversari delle tre diocesi. Se scegli questo
                  incarico il tuo nome comparirà nella sezione «Cucù».
                </span>
              </span>
              <span
                className={cn(
                  "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border",
                  cucu ? "border-oro bg-oro text-white" : "border-ardesia-2/50",
                )}
              >
                {cucu && <Check size={12} />}
              </span>
            </button>
          </div>
        )}

        {role && NO_COMMISSION_ROLES.includes(role as UserRole) && (
          <p className="text-xs muted">
            Il ruolo {ROLE_LABELS[role as UserRole]} consulta gli incarichi di tutte le commissioni e partecipa
            all&apos;Équipe Formativa.
          </p>
        )}
      </fieldset>

      <Button type="submit" full loading={loading} icon={!loading ? <ArrowRight size={16} /> : undefined}>
        Crea account e accedi
      </Button>

      <p className="text-center text-xs muted">
        Hai già un account?{" "}
        <Link href="/login" className="font-semibold text-amaranto hover:underline">
          Accedi
        </Link>
      </p>
    </form>
  );
}

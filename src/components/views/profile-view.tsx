"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Eye, EyeOff, KeyRound, LogOut, Save, ShieldCheck, UserCog, Users } from "lucide-react";
import { useSession } from "@/components/session-provider";
import { Badge, Card, SectionHeader } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Alert, Field, Select, TextInput } from "@/components/ui/form";
import { NotificationSettings } from "@/components/notification-settings";
import { COURSE_YEARS, LEVEL_LABELS, ROLE_LABELS } from "@/lib/constants";
import { isDeveloper } from "@/lib/permissions";
import { cn, errorMessage, fullName, initials, passwordScore, rpcError } from "@/lib/utils";
import { fetchCommissions } from "@/lib/queries";
import type { Commission } from "@/lib/types";

export function ProfileView() {
  const { user, supabase, updateProfile, signOut, reload: reloadSession } = useSession();
  // I campi partono dal profilo caricato e restano modificabili: nessun effetto di sincronizzazione.
  const [firstName, setFirstName] = useState(user?.profile.first_name ?? "");
  const [lastName, setLastName] = useState(user?.profile.last_name ?? "");
  const [diocese, setDiocese] = useState(user?.profile.diocese ?? "");
  const [courseYear, setCourseYear] = useState(user?.profile.course_year ?? "");
  const [phone, setPhone] = useState(user?.profile.phone ?? "");
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileErr, setProfileErr] = useState<string | null>(null);

  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [savingPw, setSavingPw] = useState(false);
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [pwErr, setPwErr] = useState<string | null>(null);

  const [rolePw, setRolePw] = useState("");
  const [rolePwConfirm, setRolePwConfirm] = useState("");
  const [savingRolePw, setSavingRolePw] = useState(false);
  const [rolePwMsg, setRolePwMsg] = useState<string | null>(null);
  const [rolePwErr, setRolePwErr] = useState<string | null>(null);

  const [commissionOptions, setCommissionOptions] = useState<Commission[]>([]);
  const [commBusy, setCommBusy] = useState<string | null>(null);
  const [commErr, setCommErr] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase) return;
    let alive = true;
    const t = setTimeout(() => {
      void fetchCommissions(supabase)
        .then((rows) => {
          if (alive) setCommissionOptions(rows);
        })
        .catch((e) => {
          if (alive) setCommErr(errorMessage(e));
        });
    }, 0);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [supabase]);

  if (!user) return null;
  const role = user.profile.role;
  const strength = passwordScore(newPw);
  const canChangeRectorPw = role === "rettore";
  const canChangeDevPw = isDeveloper(role);

  async function saveProfile() {
    setProfileErr(null);
    setProfileMsg(null);
    if (!firstName.trim() || !lastName.trim()) {
      setProfileErr("Nome e cognome sono obbligatori.");
      return;
    }
    setSavingProfile(true);
    try {
      await updateProfile({
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        diocese: diocese.trim(),
        course_year: courseYear || null,
        phone: phone.trim() || null,
      });
      setProfileMsg("Profilo aggiornato e salvato nel cloud.");
    } catch (e) {
      setProfileErr(errorMessage(e));
    } finally {
      setSavingProfile(false);
    }
  }

  async function joinCommission(slug: string) {
    if (!supabase || !user) return;
    const commission = commissionOptions.find((c) => c.slug === slug);
    if (!commission) return;
    setCommErr(null);
    setCommBusy(slug);
    try {
      const { error: err } = await supabase
        .from("commission_members")
        .insert({ commission_id: commission.id, user_id: user.profile.id, level: "membro" });
      if (err) throw err;
      await reloadSession();
    } catch (e) {
      setCommErr(errorMessage(e));
    } finally {
      setCommBusy(null);
    }
  }

  async function leaveCommission(slug: string) {
    if (!supabase || !user) return;
    const commission = commissionOptions.find((c) => c.slug === slug);
    if (!commission) return;
    setCommErr(null);
    setCommBusy(slug);
    try {
      const { error: err } = await supabase
        .from("commission_members")
        .delete()
        .eq("commission_id", commission.id)
        .eq("user_id", user.profile.id);
      if (err) throw err;
      await reloadSession();
    } catch (e) {
      setCommErr(errorMessage(e));
    } finally {
      setCommBusy(null);
    }
  }

  async function changePassword() {
    setPwErr(null);
    setPwMsg(null);
    if (!supabase) return;
    if (newPw.length < 8) {
      setPwErr("La nuova password deve avere almeno 8 caratteri.");
      return;
    }
    if (newPw !== confirmPw) {
      setPwErr("Le due password non coincidono.");
      return;
    }
    setSavingPw(true);
    try {
      const { error: err } = await supabase.auth.updateUser({ password: newPw });
      if (err) throw err;
      setPwMsg("Password dell'account aggiornata.");
      setNewPw("");
      setConfirmPw("");
    } catch (e) {
      setPwErr(errorMessage(e));
    } finally {
      setSavingPw(false);
    }
  }

  async function changeRolePassword(key: "role_password_rettore" | "role_password_sviluppatore") {
    setRolePwErr(null);
    setRolePwMsg(null);
    if (!supabase) return;
    if (rolePw.length < 6) {
      setRolePwErr("La nuova password di ruolo deve avere almeno 6 caratteri.");
      return;
    }
    if (rolePw !== rolePwConfirm) {
      setRolePwErr("Le due password non coincidono.");
      return;
    }
    setSavingRolePw(true);
    try {
      const { error: err } = await supabase.rpc("aggiorna_password_ruolo", { p_key: key, p_new_password: rolePw });
      if (err) throw new Error(rpcError(err));
      setRolePwMsg("Password di ruolo aggiornata (salvata in forma cifrata sul database).");
      setRolePw("");
      setRolePwConfirm("");
    } catch (e) {
      setRolePwErr(errorMessage(e));
    } finally {
      setSavingRolePw(false);
    }
  }

  return (
    <div className="space-y-4">
      <SectionHeader title="Profilo" subtitle="I tuoi dati, la sicurezza dell'account e le credenziali di ruolo." />

      <Card>
        <div className="flex items-center gap-3">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-notte text-lg font-bold text-white">
            {initials(user.profile.first_name, user.profile.last_name)}
          </span>
          <div className="min-w-0">
            <p className="font-display text-xl font-semibold text-notte">{fullName(user.profile)}</p>
            <p className="text-sm muted">{user.profile.email}</p>
            <div className="mt-1 flex flex-wrap gap-1.5">
              <Badge tone="amaranto">{ROLE_LABELS[role]}</Badge>
              {user.commissions.map((c) => (
                <Badge key={c.commission_id} tone="neutral">
                  {c.name} · {LEVEL_LABELS[c.level]}
                </Badge>
              ))}
            </div>
          </div>
        </div>
      </Card>

      <Card>
        <SectionHeader title="Dati personali" icon={<UserCog size={18} className="text-oro" />} />
        <div className="space-y-3">
          {profileErr && <Alert tone="danger">{profileErr}</Alert>}
          {profileMsg && <Alert tone="ok">{profileMsg}</Alert>}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Nome" required>
              <TextInput value={firstName} onChange={(e) => setFirstName(e.target.value)} />
            </Field>
            <Field label="Cognome" required>
              <TextInput value={lastName} onChange={(e) => setLastName(e.target.value)} />
            </Field>
            <Field label="Diocesi">
              <TextInput value={diocese} onChange={(e) => setDiocese(e.target.value)} />
            </Field>
            <Field label="Anno di corso / appartenenza">
              <Select value={courseYear} onChange={(e) => setCourseYear(e.target.value)}>
                <option value="">—</option>
                {COURSE_YEARS.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Telefono" hint="Visibile nella tua scheda dell'anagrafica.">
              <TextInput type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+39 …" />
            </Field>
            <Field label="Email (identificativo di accesso)">
              <TextInput value={user.profile.email} disabled readOnly />
            </Field>
          </div>
          <Button loading={savingProfile} icon={!savingProfile ? <Save size={15} /> : undefined} onClick={() => void saveProfile()}>
            Salva dati personali
          </Button>
        </div>
      </Card>

      <Card>
        <SectionHeader
          title="Le mie commissioni"
          subtitle="Puoi iscriverti o uscire liberamente; il Rettore e i responsabili possono cambiare il tuo livello."
          icon={<Users size={18} className="text-oro" />}
        />
        <div className="space-y-2">
          {commErr && <Alert tone="danger">{commErr}</Alert>}
          <div className="grid gap-1.5 sm:grid-cols-2">
            {commissionOptions.map((c) => {
              const mine = user.commissions.find((m) => m.slug === c.slug);
              return (
                <div
                  key={c.slug}
                  className={cn(
                    "flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2",
                    mine ? "border-notte/30 bg-avorio-2/60" : "border-avorio-3",
                  )}
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-notte">{c.name}</span>
                    {mine && <span className="text-[0.68rem] muted">{LEVEL_LABELS[mine.level]}</span>}
                  </span>
                  {mine ? (
                    <Button size="sm" variant="ghost" loading={commBusy === c.slug} onClick={() => void leaveCommission(c.slug)}>
                      Esci
                    </Button>
                  ) : (
                    <Button size="sm" loading={commBusy === c.slug} onClick={() => void joinCommission(c.slug)}>
                      Iscrivimi
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </Card>

      <Card>
        <SectionHeader title="Password dell'account" icon={<KeyRound size={18} className="text-oro" />} />
        <div className="space-y-3">
          {pwErr && <Alert tone="danger">{pwErr}</Alert>}
          {pwMsg && <Alert tone="ok">{pwMsg}</Alert>}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Nuova password" required>
              <div className="relative">
                <TextInput
                  type={showPw ? "text" : "password"}
                  autoComplete="new-password"
                  value={newPw}
                  onChange={(e) => setNewPw(e.target.value)}
                  className="pr-11"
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
              {newPw && <p className="mt-1 text-[0.7rem] muted">Sicurezza: {strength.label}</p>}
            </Field>
            <Field label="Conferma nuova password" required>
              <TextInput
                type={showPw ? "text" : "password"}
                autoComplete="new-password"
                value={confirmPw}
                onChange={(e) => setConfirmPw(e.target.value)}
              />
            </Field>
          </div>
          <Button loading={savingPw} onClick={() => void changePassword()}>
            Aggiorna password
          </Button>
        </div>
      </Card>

      {(canChangeRectorPw || canChangeDevPw) && (
        <Card className="border-l-4 border-l-oro">
          <SectionHeader
            title={canChangeRectorPw ? "Password Rettore" : "Password Sviluppatore"}
            icon={<ShieldCheck size={18} className="text-oro" />}
          />
          <div className="space-y-3">
            {rolePwErr && <Alert tone="danger">{rolePwErr}</Alert>}
            {rolePwMsg && <Alert tone="ok">{rolePwMsg}</Alert>}
            <p className="text-xs muted">
              È la password richiesta alla registrazione dei nuovi {canChangeRectorPw ? "Rettori" : "Sviluppatori"}. Viene
              salvata solo come hash bcrypt in <span className="font-mono">app_settings</span> e verificata sul server.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Nuova password di ruolo" required>
                <TextInput type="password" autoComplete="new-password" value={rolePw} onChange={(e) => setRolePw(e.target.value)} />
              </Field>
              <Field label="Conferma" required>
                <TextInput type="password" autoComplete="new-password" value={rolePwConfirm} onChange={(e) => setRolePwConfirm(e.target.value)} />
              </Field>
            </div>
            <Button
              loading={savingRolePw}
              onClick={() => void changeRolePassword(canChangeRectorPw ? "role_password_rettore" : "role_password_sviluppatore")}
            >
              Aggiorna password di ruolo
            </Button>
          </div>
        </Card>
      )}

      <NotificationSettings userId={user.profile.id} supabase={supabase} />

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-notte">Informazioni sull&apos;app</p>
            <p className="text-xs muted">Attribuzione, versione e crediti professionali.</p>
          </div>
          <Link href="/info" className="btn btn-ghost btn-sm">
            Apri
          </Link>
        </div>
      </Card>

      <Button variant="ghost" icon={<LogOut size={15} />} onClick={() => void signOut()}>
        Esci dall&apos;account
      </Button>
    </div>
  );
}

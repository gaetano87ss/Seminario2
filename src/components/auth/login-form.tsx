"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Eye, EyeOff, Lock, Mail } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Alert, Field, TextInput } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { isValidEmail } from "@/lib/utils";

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [mode, setMode] = useState<"login" | "recover">("login");

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);

    if (!isValidEmail(email)) {
      setError("Inserisci un indirizzo email valido.");
      return;
    }

    const supabase = createClient();
    setLoading(true);
    try {
      if (mode === "recover") {
        const { error: recErr } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
          redirectTo: `${window.location.origin}/auth/callback?next=/aggiorna-password`,
        });
        if (recErr) throw recErr;
        setInfo("Ti abbiamo inviato un'email con il link per reimpostare la password. Controlla anche la posta indesiderata.");
        return;
      }

      if (!password) {
        setError("Inserisci la password del tuo account.");
        return;
      }

      const { error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      if (authError) {
        if (authError.message.toLowerCase().includes("invalid login")) {
          throw new Error("Email o password non corretti.");
        }
        if (authError.message.toLowerCase().includes("email not confirmed")) {
          throw new Error("Email non ancora confermata. Contatta il Rettore.");
        }
        throw authError;
      }
      router.replace("/dashboard");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Accesso non riuscito.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {error && <Alert tone="danger">{error}</Alert>}
      {info && <Alert tone="ok">{info}</Alert>}

      <Field label="Email" htmlFor="email" required>
        <div className="relative">
          <Mail size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ardesia-2" />
          <TextInput
            id="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            required
            className="pl-9"
            placeholder="nome.cognome@diocesi.it"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
      </Field>

      {mode === "login" && (
        <Field label="Password" htmlFor="password" required>
          <div className="relative">
            <Lock size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ardesia-2" />
            <TextInput
              id="password"
              type={showPw ? "text" : "password"}
              autoComplete="current-password"
              required
              className="pl-9 pr-11"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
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
        </Field>
      )}

      <Button type="submit" full loading={loading} icon={!loading ? <ArrowRight size={16} /> : undefined}>
        {mode === "login" ? "Accedi" : "Invia link di recupero"}
      </Button>

      <div className="flex items-center justify-between text-xs">
        <button
          type="button"
          className="font-semibold text-notte underline-offset-2 hover:underline"
          onClick={() => {
            setMode(mode === "login" ? "recover" : "login");
            setError(null);
            setInfo(null);
          }}
        >
          {mode === "login" ? "Password dimenticata?" : "Torna all'accesso"}
        </button>
        <Link href="/registrazione" className="font-semibold text-amaranto hover:underline">
          Nuova registrazione
        </Link>
      </div>

      <p className="border-t border-avorio-3 pt-3 text-[0.7rem] leading-relaxed muted">
        Il primo accesso va fatto con l&apos;account creato in fase di registrazione. Le password di ruolo (Vescovo,
        Rettore, Formatori, Padri Spirituali, Sviluppatore) servono <strong>solo</strong> alla registrazione e sono
        verificate sul server.
      </p>
    </form>
  );
}

"use client";

import { useState } from "react";
import Link from "next/link";
import { Send } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Alert, Field, TextInput } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { isValidEmail } from "@/lib/utils";

export function RecoverForm() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!isValidEmail(email)) {
      setError("Inserisci un indirizzo email valido.");
      return;
    }
    setLoading(true);
    try {
      const supabase = createClient();
      const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
        redirectTo: `${window.location.origin}/auth/callback?next=/aggiorna-password`,
      });
      if (err) throw err;
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invio non riuscito.");
    } finally {
      setLoading(false);
    }
  }

  if (sent) {
    return (
      <div className="space-y-4">
        <Alert tone="ok">
          Se l&apos;indirizzo <strong>{email}</strong> è registrato, riceverai a breve un&apos;email con il link per
          reimpostare la password. Il link scade dopo un&apos;ora.
        </Alert>
        <Link href="/login" className="btn btn-ghost w-full">
          Torna all&apos;accesso
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {error && <Alert tone="danger">{error}</Alert>}
      <Field label="Email dell'account" htmlFor="email" required>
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
      <Button type="submit" full loading={loading} icon={!loading ? <Send size={16} /> : undefined}>
        Invia link di recupero
      </Button>
      <p className="text-center text-xs muted">
        <Link href="/login" className="font-semibold text-amaranto hover:underline">
          Torna all&apos;accesso
        </Link>
      </p>
    </form>
  );
}

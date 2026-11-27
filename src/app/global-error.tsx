"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    // Registrazione best-effort dell'errore (se la sessione è attiva)
    try {
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
      if (!supabaseUrl) return;
      void fetch("/api/health?source=client-error&probe=0", { method: "HEAD" }).catch(() => {});
    } catch {
      /* nessun errore bloccante */
    }
    console.error("[Seminario 2.0]", error.message);
  }, [error]);

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-5">
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-amaranto">Errore imprevisto</p>
      <h1 className="font-display text-2xl font-semibold text-notte">Qualcosa non ha funzionato</h1>
      <p className="text-sm muted">
        L&apos;errore è stato intercettato e non ha compromesso i dati salvati nel cloud. Riprova: se persiste, segnala
        il codice <span className="font-mono text-xs">{error.digest ?? "n/d"}</span> allo sviluppatore.
      </p>
      <Button onClick={reset}>Riprova</Button>
      <a href="/dashboard">
        <Button variant="ghost" full>
          Torna alla Home
        </Button>
      </a>
    </div>
  );
}

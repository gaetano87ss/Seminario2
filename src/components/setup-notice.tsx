import { AlertTriangle, Database, KeyRound } from "lucide-react";

/** Mostrata quando le variabili d'ambiente di Supabase non sono presenti. */
export function SetupNotice() {
  return (
    <div className="space-y-4 text-sm">
      <div className="flex items-start gap-3 rounded-xl border border-[#eed9ac] bg-[#fbf0da] p-3 text-[#7a4e0f]">
        <AlertTriangle size={18} className="mt-0.5 shrink-0" />
        <p className="font-medium">
          Configurazione cloud mancante: l&apos;applicazione è pronta, ma deve essere collegata al progetto Supabase.
        </p>
      </div>

      <ol className="space-y-3">
        <li className="flex gap-3">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-notte text-[0.7rem] font-bold text-white">1</span>
          <div>
            <p className="flex items-center gap-1.5 font-semibold text-notte">
              <Database size={14} /> Crea il progetto Supabase
            </p>
            <p className="muted">
              Su <span className="font-mono text-xs">supabase.com</span> crea un progetto gratuito e, nell&apos;SQL Editor,
              esegui il file <span className="font-mono text-xs">supabase/migrations/0001_seminario2.sql</span>.
            </p>
          </div>
        </li>
        <li className="flex gap-3">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-notte text-[0.7rem] font-bold text-white">2</span>
          <div>
            <p className="flex items-center gap-1.5 font-semibold text-notte">
              <KeyRound size={14} /> Imposta le variabili d&apos;ambiente
            </p>
            <p className="muted">
              Su Vercel (o nel file <span className="font-mono text-xs">.env.local</span>) aggiungi{" "}
              <span className="font-mono text-xs">NEXT_PUBLIC_SUPABASE_URL</span>,{" "}
              <span className="font-mono text-xs">NEXT_PUBLIC_SUPABASE_ANON_KEY</span> e{" "}
              <span className="font-mono text-xs">HEALTH_TOKEN</span>.
            </p>
          </div>
        </li>
      </ol>

      <p className="text-xs muted">
        La guida completa passo-passo (deploy, QR Code, monitor anti-pausa) è in{" "}
        <span className="font-mono">GUIDA-DEPLOY.md</span>.
      </p>
    </div>
  );
}

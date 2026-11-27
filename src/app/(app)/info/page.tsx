import { APP_AUTHOR, APP_CREDIT, APP_INSTITUTION, APP_NAME, APP_VERSION } from "@/lib/constants";
import { Crest } from "@/components/brand/crest";
import { Card, SectionHeader } from "@/components/ui/primitives";
import { InstallGuide } from "@/components/install-guide";

export const metadata = { title: "Informazioni" };

export default function InfoPage() {
  return (
    <div className="space-y-4">
      <SectionHeader title={`Informazioni su ${APP_NAME}`} subtitle="Attribuzione, finalità e crediti professionali." />

      <Card className="text-center">
        <div className="flex flex-col items-center gap-3 py-2">
          <Crest size={72} />
          <div>
            <h2 className="font-display text-2xl font-semibold text-notte">{APP_NAME}</h2>
            <p className="text-[0.7rem] font-semibold uppercase tracking-[0.18em] text-oro">{APP_INSTITUTION}</p>
          </div>
          <p className="max-w-sm text-sm muted">
            Applicazione ufficiale della comunità seminarile: liturgia, calendario, commissioni, incarichi, comunicazioni
            e vita dell&apos;Équipe Formativa, con dati sempre sincronizzati nel cloud.
          </p>
          <div className="rounded-xl border border-oro/40 bg-oro-3/40 px-4 py-3">
            <p className="text-sm font-semibold text-notte">{APP_CREDIT}</p>
            <p className="mt-1 text-xs muted">Autore e sviluppatore: {APP_AUTHOR}</p>
          </div>
          <p className="text-[0.7rem] text-ardesia-2">Versione {APP_VERSION} · PWA installabile · React / Next.js + Supabase</p>
        </div>
      </Card>

      <Card>
        <SectionHeader title="Installa sul telefono" />
        <InstallGuide />
      </Card>

      <Card>
        <SectionHeader title="Tecnologia e sicurezza" />
        <ul className="space-y-1.5 text-sm muted">
          <li>• Backend cloud Supabase (PostgreSQL, Auth, Storage, Realtime) con Row Level Security su ogni tabella.</li>
          <li>• Le password di ruolo sono conservate come hash bcrypt e verificate solo sul server (funzione RPC).</li>
          <li>• Endpoint <span className="font-mono text-xs">/api/health</span> e cron automatico anti-pausa del database.</li>
          <li>• Sezioni riservate all&apos;Équipe Formativa e permessi per commissione applicati sia nell&apos;interfaccia sia nel database.</li>
          <li>• Eliminazione utenti riservata esclusivamente al Rettore.</li>
        </ul>
      </Card>

      <p className="pb-2 text-center text-[0.68rem] leading-relaxed text-ardesia-2">
        {APP_CREDIT}
        <br />© {new Date().getFullYear()} {APP_AUTHOR} · {APP_INSTITUTION}
      </p>
    </div>
  );
}

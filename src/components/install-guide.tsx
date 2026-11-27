"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Download, Share, Smartphone } from "lucide-react";
import { Badge } from "@/components/ui/primitives";

type Platform = "android" | "ios" | "desktop";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function InstallGuide() {
  const [platform, setPlatform] = useState<Platform>("desktop");
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    const detect = () => {
      const ua = navigator.userAgent;
      if (/android/i.test(ua)) setPlatform("android");
      else if (/iphone|ipad|ipod/i.test(ua) || (/Macintosh/.test(ua) && "ontouchend" in document)) setPlatform("ios");
      else setPlatform("desktop");

      const standalone =
        window.matchMedia("(display-mode: standalone)").matches ||
        (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
      setInstalled(standalone);
    };
    // rinvio al tick successivo: nessun setState sincrono nel corpo dell'effetto
    const timer = setTimeout(detect, 0);

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("beforeinstallprompt", onPrompt);
    };
  }, []);

  if (installed) {
    return (
      <div className="flex items-center gap-2 rounded-lg bg-[#e3f0e8] px-3 py-2 text-sm text-[#1f5238]">
        <CheckCircle2 size={16} /> L&apos;app è già installata su questo dispositivo.
      </div>
    );
  }

  return (
    <div className="space-y-3 text-sm">
      <div className="flex gap-1.5">
        {(["android", "ios", "desktop"] as Platform[]).map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setPlatform(p)}
            className={`rounded-full border px-3 py-1 text-xs font-semibold capitalize ${
              platform === p ? "border-notte bg-notte text-white" : "border-avorio-3 text-ardesia"
            }`}
          >
            {p === "desktop" ? "Computer" : p}
          </button>
        ))}
      </div>

      {platform === "android" && (
        <ol className="list-decimal space-y-1 pl-5 muted">
          <li>Apri questo indirizzo con <strong>Chrome</strong> su Android.</li>
          <li>Tocca il menu ⋮ in alto a destra.</li>
          <li>Scegli <strong>“Installa app”</strong> (o “Aggiungi a schermata Home”).</li>
          <li>Conferma: l&apos;icona Seminario 2.0 comparirà tra le app.</li>
        </ol>
      )}

      {platform === "ios" && (
        <ol className="list-decimal space-y-1 pl-5 muted">
          <li>Apri questo indirizzo con <strong>Safari</strong> su iPhone o iPad.</li>
          <li>Tocca il pulsante <Share size={12} className="inline" /> <strong>Condividi</strong> in basso.</li>
          <li>Scorri e scegli <strong>“Aggiungi a Home”</strong>.</li>
          <li>Tocca <strong>Aggiungi</strong>: l&apos;app si apre a schermo intero.</li>
        </ol>
      )}

      {platform === "desktop" && (
        <ol className="list-decimal space-y-1 pl-5 muted">
          <li>Apri il link nel browser Chrome o Edge.</li>
          <li>Clicca l&apos;icona di installazione nella barra degli indirizzi.</li>
          <li>Oppure usa il pulsante qui sotto.</li>
        </ol>
      )}

      {installEvent && (
        <button
          type="button"
          className="btn btn-accent w-full"
          onClick={async () => {
            await installEvent.prompt();
            const choice = await installEvent.userChoice;
            if (choice.outcome === "accepted") setInstalled(true);
            setInstallEvent(null);
          }}
        >
          <Download size={16} /> Installa ora
        </button>
      )}

      <p className="flex items-start gap-1.5 text-[0.7rem] text-ardesia-2">
        <Smartphone size={12} className="mt-0.5 shrink-0" />
        <span>
          L&apos;app funziona solo con connessione: tutti i dati sono sincronizzati nel cloud e restano disponibili su
          qualsiasi dispositivo. <Badge tone="ok">PWA</Badge>
        </span>
      </p>
    </div>
  );
}

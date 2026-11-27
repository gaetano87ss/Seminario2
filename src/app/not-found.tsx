import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/form";

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-5">
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-oro">Seminario 2.0</p>
      <h1 className="font-display text-3xl font-semibold text-notte">Pagina non trovata</h1>
      <Alert tone="info">
        La sezione che cerchi non esiste o non è più disponibile. Se pensi sia un errore, contatta il Rettore.
      </Alert>
      <a href="/dashboard">
        <Button full>Torna alla Home</Button>
      </a>
    </div>
  );
}

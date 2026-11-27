"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { BarChart3, CheckCircle2, Plus, Trash2, Vote } from "lucide-react";
import { useSession } from "@/components/session-provider";
import { Badge, Card, EmptyState, SkeletonList } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Alert, Field, TextArea, TextInput } from "@/components/ui/form";
import { fetchPolls } from "@/lib/queries";
import type { Poll } from "@/lib/types";
import { canCreatePolls } from "@/lib/permissions";
import { errorMessage, formatDateTimeIt, relativeTimeIt, rpcError, truncate } from "@/lib/utils";

interface DraftOption {
  label: string;
}

export function PollsPanel() {
  const { supabase, user } = useSession();
  const [polls, setPolls] = useState<Poll[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [question, setQuestion] = useState("");
  const [description, setDescription] = useState("");
  const [multiple, setMultiple] = useState(false);
  const [anonymous, setAnonymous] = useState(false);
  const [closesAt, setClosesAt] = useState("");
  const [options, setOptions] = useState<DraftOption[]>([{ label: "" }, { label: "" }]);
  const [selection, setSelection] = useState<Record<string, string[]>>({});
  const [toDelete, setToDelete] = useState<Poll | null>(null);
  // Orologio campionato a ogni caricamento (mai new Date() durante il render)
  const [now, setNow] = useState<number>(() => Date.now());

  const canCreate = canCreatePolls(user?.profile.role);

  const load = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchPolls(supabase);
      setPolls(data);
      setNow(Date.now());
      const mine: Record<string, string[]> = {};
      for (const p of data) {
        mine[p.id] = p.votes.filter((v) => v.user_id === user?.profile.id).map((v) => v.option_id);
      }
      setSelection(mine);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [supabase, user?.profile.id]);

  useEffect(() => {
    // caricamento differito: evita setState sincrono nel corpo dell'effetto
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  // Conteggio in tempo reale: Realtime su poll_votes
  useEffect(() => {
    if (!supabase) return;
    const channel = supabase
      .channel("poll_votes_live")
      .on("postgres_changes", { event: "*", schema: "public", table: "poll_votes" }, () => {
        void load();
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [supabase, load]);

  async function createPoll() {
    if (!supabase || !user) return;
    setFormError(null);
    const cleanOptions = options.map((o) => o.label.trim()).filter(Boolean);
    if (question.trim().length < 5) return setFormError("La domanda è troppo breve.");
    if (cleanOptions.length < 2) return setFormError("Inserisci almeno due opzioni.");
    setSaving(true);
    try {
      const { data: poll, error: err } = await supabase
        .from("polls")
        .insert({
          question: question.trim(),
          description: description.trim() || null,
          multiple_choice: multiple,
          anonymous,
          closes_at: closesAt ? new Date(closesAt).toISOString() : null,
          created_by: user.profile.id,
        })
        .select("id")
        .single();
      if (err) throw err;

      const { error: optErr } = await supabase.from("poll_options").insert(
        cleanOptions.map((label, i) => ({ poll_id: poll.id, label, sort_order: i })),
      );
      if (optErr) throw optErr;

      setOpen(false);
      setQuestion("");
      setDescription("");
      setMultiple(false);
      setAnonymous(false);
      setClosesAt("");
      setOptions([{ label: "" }, { label: "" }]);
      await load();
    } catch (e) {
      setFormError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  async function vote(poll: Poll, optionId: string) {
    if (!supabase) return;
    setError(null);
    const current = selection[poll.id] ?? [];
    let next: string[];
    if (poll.multiple_choice) {
      next = current.includes(optionId) ? current.filter((id) => id !== optionId) : [...current, optionId];
    } else {
      next = [optionId];
    }
    if (next.length === 0) {
      // annulla il voto
      const { error: delErr } = await supabase.from("poll_votes").delete().eq("poll_id", poll.id).eq("user_id", user?.profile.id ?? "");
      if (delErr) {
        setError(errorMessage(delErr));
        return;
      }
      setSelection({ ...selection, [poll.id]: [] });
      await load();
      return;
    }
    setSelection({ ...selection, [poll.id]: next });
    const { error: err } = await supabase.rpc("vota_sondaggio", { p_poll_id: poll.id, p_option_ids: next });
    if (err) {
      setError(rpcError(err));
      await load();
      return;
    }
    await load();
  }

  async function remove() {
    if (!supabase || !toDelete) return;
    setSaving(true);
    try {
      const { error: err } = await supabase.from("polls").delete().eq("id", toDelete.id);
      if (err) throw err;
      setToDelete(null);
      await load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  const totalVoters = useMemo(() => {
    const map: Record<string, Set<string>> = {};
    for (const p of polls) map[p.id] = new Set(p.votes.map((v) => v.user_id));
    return map;
  }, [polls]);

  return (
    <div className="space-y-3">
      {error && <Alert tone="danger">{error}</Alert>}
      {canCreate && (
        <Button size="sm" icon={<Plus size={15} />} onClick={() => { setFormError(null); setOpen(true); }}>
          Nuovo sondaggio
        </Button>
      )}

      {loading && <SkeletonList rows={2} />}
      {!loading && polls.length === 0 && <EmptyState title="Nessun sondaggio" description="I sondaggi della comunità compariranno qui." icon={<Vote size={22} />} />}

      {polls.map((p) => {
        const closed = p.closes_at ? new Date(p.closes_at).getTime() < now : false;
        const total = totalVoters[p.id]?.size ?? 0;
        const mySel = selection[p.id] ?? [];
        return (
          <Card key={p.id}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge tone="notte">{p.multiple_choice ? "Risposta multipla" : "Risposta singola"}</Badge>
                  <Badge tone="neutral">{p.anonymous ? "Anonimo" : "Palese"}</Badge>
                  {closed && <Badge tone="danger">Chiuso</Badge>}
                </div>
                <h3 className="mt-1.5 font-display text-base font-semibold text-notte">{p.question}</h3>
                {p.description && <p className="text-xs muted">{p.description}</p>}
              </div>
              {p.created_by === user?.profile.id && (
                <button className="rounded-md p-1 text-danger hover:bg-[#f9e3e1]" onClick={() => setToDelete(p)} aria-label="Elimina sondaggio">
                  <Trash2 size={13} />
                </button>
              )}
            </div>

            <div className="mt-2 space-y-1.5">
              {p.options.map((o) => {
                const votes = p.votes.filter((v) => v.option_id === o.id).length;
                const pct = total > 0 ? Math.round((votes / total) * 100) : 0;
                const mine = mySel.includes(o.id);
                return (
                  <button
                    key={o.id}
                    type="button"
                    disabled={closed}
                    onClick={() => void vote(p, o.id)}
                    className={`relative w-full overflow-hidden rounded-lg border px-3 py-2 text-left transition ${
                      mine ? "border-amaranto bg-amaranto/[0.06]" : "border-avorio-3 bg-[#fffdf8] hover:bg-avorio-2/60"
                    } ${closed ? "cursor-default" : ""}`}
                  >
                    <span
                      className="absolute inset-y-0 left-0 bg-oro/15"
                      style={{ width: `${pct}%` }}
                      aria-hidden
                    />
                    <span className="relative flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-sm font-medium text-notte">
                        {mine && <CheckCircle2 size={13} className="text-amaranto" />}
                        {o.label}
                      </span>
                      <span className="shrink-0 text-xs font-semibold text-ardesia">
                        {votes} · {pct}%
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.7rem] muted">
              <span className="flex items-center gap-1">
                <BarChart3 size={11} /> {total} {total === 1 ? "partecipante" : "partecipanti"}
              </span>
              {p.closes_at && <span>Scade {formatDateTimeIt(p.closes_at)} ({relativeTimeIt(p.closes_at)})</span>}
              <span>Creato {relativeTimeIt(p.created_at)}</span>
            </div>
          </Card>
        );
      })}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Nuovo sondaggio"
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Annulla
            </Button>
            <Button loading={saving} onClick={() => void createPoll()}>
              Crea sondaggio
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {formError && <Alert tone="danger">{formError}</Alert>}
          <Field label="Domanda" required>
            <TextInput value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={200} />
          </Field>
          <Field label="Descrizione">
            <TextArea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
          </Field>
          <div className="space-y-2">
            <p className="label mb-1">Opzioni</p>
            {options.map((o, i) => (
              <div key={i} className="flex gap-2">
                <TextInput
                  value={o.label}
                  onChange={(e) => setOptions(options.map((x, idx) => (idx === i ? { label: e.target.value } : x)))}
                  placeholder={`Opzione ${i + 1}`}
                />
                {options.length > 2 && (
                  <button
                    className="rounded-md px-2 text-danger hover:bg-[#f9e3e1]"
                    onClick={() => setOptions(options.filter((_, idx) => idx !== i))}
                    aria-label="Rimuovi opzione"
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            ))}
            <Button size="sm" variant="ghost" icon={<Plus size={13} />} onClick={() => setOptions([...options, { label: "" }])}>
              Aggiungi opzione
            </Button>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="flex items-center gap-2 rounded-lg border border-avorio-3 px-3 py-2 text-sm">
              <input type="checkbox" checked={multiple} onChange={(e) => setMultiple(e.target.checked)} className="h-4 w-4 accent-[#14213d]" />
              Risposta multipla
            </label>
            <label className="flex items-center gap-2 rounded-lg border border-avorio-3 px-3 py-2 text-sm">
              <input type="checkbox" checked={anonymous} onChange={(e) => setAnonymous(e.target.checked)} className="h-4 w-4 accent-[#14213d]" />
              Voto anonimo
            </label>
          </div>
          <Field label="Scadenza (facoltativa)">
            <TextInput type="datetime-local" value={closesAt} onChange={(e) => setClosesAt(e.target.value)} />
          </Field>
        </div>
      </Modal>

      <Modal
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        title="Eliminare il sondaggio?"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setToDelete(null)}>
              Annulla
            </Button>
            <Button variant="danger" loading={saving} onClick={() => void remove()}>
              Elimina
            </Button>
          </>
        }
      >
        <p className="text-sm">
          <strong>{truncate(toDelete?.question ?? "", 80)}</strong> e tutti i voti raccolti verranno eliminati.
        </p>
      </Modal>
    </div>
  );
}

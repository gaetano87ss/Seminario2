"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Eye, Paperclip, Plus, Trash2 } from "lucide-react";
import { useSession } from "@/components/session-provider";
import { Badge, Card, EmptyState, SkeletonList } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Alert, Field, Select, TextArea, TextInput } from "@/components/ui/form";
import { fetchCommissions, fetchNotices } from "@/lib/queries";
import type { Commission } from "@/lib/types";
import type { Notice, Priority } from "@/lib/types";
import { PRIORITY_LABELS } from "@/lib/constants";
import { canCreatePolls, canDeleteUsers } from "@/lib/permissions";
import { errorMessage, formatDateTimeIt, fullName, relativeTimeIt, truncate } from "@/lib/utils";

const MAX_FILE = 5 * 1024 * 1024;

export function NoticesPanel() {
  const { supabase, user } = useSession();
  const [notices, setNotices] = useState<Notice[]>([]);
  const [myReads, setMyReads] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState<{ title: string; body: string; priority: Priority; file: File | null }>({
    title: "",
    body: "",
    priority: "normale",
    file: null,
  });
  const [toDelete, setToDelete] = useState<Notice | null>(null);
  const [commissions, setCommissions] = useState<Commission[]>([]);
  const [commissionId, setCommissionId] = useState("");

  // Pubblicano: Rettore, Formatori, Padri Spirituali, Vescovo e i membri di una commissione.
  const myCommissions = user?.commissions ?? [];
  const canPublish = canCreatePolls(user?.profile.role) || myCommissions.length > 0;

  const load = useCallback(async () => {
    if (!supabase || !user) return;
    setLoading(true);
    setError(null);
    try {
      const [list, reads, comms] = await Promise.all([
        fetchNotices(supabase),
        supabase.from("notice_reads").select("notice_id").eq("user_id", user.profile.id),
        fetchCommissions(supabase),
      ]);
      if (reads.error) throw reads.error;
      setNotices(list);
      setMyReads(new Set((reads.data ?? []).map((r) => r.notice_id as string)));
      setCommissions(comms);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [supabase, user]);

  useEffect(() => {
    // caricamento differito: evita setState sincrono nel corpo dell'effetto
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  async function publish() {
    if (!supabase || !user) return;
    setFormError(null);
    if (form.title.trim().length < 3) return setFormError("Il titolo deve avere almeno 3 caratteri.");
    if (form.body.trim().length < 5) return setFormError("Il testo dell'avviso è troppo breve.");
    if (form.file && form.file.size > MAX_FILE) return setFormError("L'allegato supera i 5 MB consentiti.");

    setSaving(true);
    try {
      let attachmentUrl: string | null = null;
      if (form.file) {
        const safeName = form.file.name.replace(/[^\w.\-]+/g, "_");
        const path = `avvisi/${Date.now()}-${safeName}`;
        const { error: upErr } = await supabase.storage.from("allegati").upload(path, form.file, { upsert: false });
        if (upErr) throw upErr;
        const { data } = supabase.storage.from("allegati").getPublicUrl(path);
        attachmentUrl = data.publicUrl;
      }
      const { error: err } = await supabase.from("notices").insert({
        title: form.title.trim(),
        body: form.body.trim(),
        priority: form.priority,
        attachment_url: attachmentUrl,
        commission_id: commissionId || null,
        created_by: user.profile.id,
      });
      if (err) throw err;
      setOpen(false);
      setCommissionId("");
      setForm({ title: "", body: "", priority: "normale", file: null });
      await load();
    } catch (e) {
      setFormError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  // Avvisi in arrivo: Realtime + notifica sul telefono mentre l'app è aperta
  useEffect(() => {
    if (!supabase || !user) return;
    const seen = new Set(notices.map((n) => n.id));
    const channel = supabase
      .channel("notices_live")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notices" }, (payload) => {
        const row = payload.new as { id: string; title: string; body: string; created_by: string };
        if (seen.has(row.id)) return;
        seen.add(row.id);
        if (row.created_by === user.profile.id) {
          void load();
          return;
        }
        if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
          try {
            new Notification("Nuovo avviso · Seminario 2.0", {
              body: `${row.title} — ${row.body.slice(0, 120)}`,
              icon: "/icons/icon-192.png",
              tag: row.id,
            });
          } catch {
            /* alcuni browser richiedono il service worker: la notifica resta facoltativa */
          }
        }
        void load();
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supabase, user?.profile.id]);

  async function markRead(n: Notice) {
    if (!supabase || !user || myReads.has(n.id)) return;
    setMyReads((prev) => new Set(prev).add(n.id));
    const { error: err } = await supabase.from("notice_reads").insert({ notice_id: n.id, user_id: user.profile.id });
    if (err) {
      setMyReads((prev) => {
        const next = new Set(prev);
        next.delete(n.id);
        return next;
      });
      setError(errorMessage(err));
      return;
    }
    void load();
  }

  async function remove() {
    if (!supabase || !toDelete) return;
    setSaving(true);
    try {
      const { error: err } = await supabase.from("notices").delete().eq("id", toDelete.id);
      if (err) throw err;
      setToDelete(null);
      await load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  const canDelete = (n: Notice) => n.created_by === user?.profile.id || canDeleteUsers(user?.profile.role);

  return (
    <div className="space-y-3">
      {error && <Alert tone="danger">{error}</Alert>}

      {canPublish && (
        <Button size="sm" icon={<Plus size={15} />} onClick={() => { setFormError(null); setOpen(true); }}>
          Nuovo avviso
        </Button>
      )}

      {loading && <SkeletonList rows={3} />}
      {!loading && notices.length === 0 && <EmptyState title="Nessun avviso" description="Gli avvisi pubblicati compariranno qui." />}

      {notices.map((n) => {
        const readCount = n.reads?.[0]?.count ?? 0;
        const isRead = myReads.has(n.id);
        return (
          <Card key={n.id}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge tone={n.priority === "urgente" ? "danger" : n.priority === "importante" ? "warn" : "neutral"}>
                    {PRIORITY_LABELS[n.priority]}
                  </Badge>
                  {n.commission?.name && <Badge tone="amaranto">{n.commission.name}</Badge>}
                  {isRead && (
                    <Badge tone="ok">
                      <CheckCircle2 size={10} /> Letto
                    </Badge>
                  )}
                </div>
                <h3 className="mt-1.5 font-display text-base font-semibold text-notte">{n.title}</h3>
                <p className="mt-1 whitespace-pre-line text-sm text-notte/85">{n.body}</p>
                <p className="mt-1.5 text-[0.7rem] text-ardesia-2">
                  {fullName(n.author)} · {formatDateTimeIt(n.created_at)} ({relativeTimeIt(n.created_at)})
                </p>
                {n.attachment_url && (
                  <a
                    href={n.attachment_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-amaranto hover:underline"
                  >
                    <Paperclip size={12} /> Allegato
                  </a>
                )}
              </div>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-avorio-3 pt-2">
              {!isRead ? (
                <Button size="sm" variant="ghost" icon={<Eye size={13} />} onClick={() => void markRead(n)}>
                  Conferma lettura
                </Button>
              ) : (
                <span className="text-[0.7rem] muted">Lettura confermata</span>
              )}
              <span className="text-[0.7rem] muted">· {readCount} letture</span>
              {canDelete(n) && (
                <button
                  className="ml-auto rounded-md p-1 text-danger hover:bg-[#f9e3e1]"
                  onClick={() => setToDelete(n)}
                  aria-label="Elimina avviso"
                >
                  <Trash2 size={13} />
                </button>
              )}
            </div>
          </Card>
        );
      })}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Nuovo avviso"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Annulla
            </Button>
            <Button loading={saving} onClick={() => void publish()}>
              Pubblica
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {formError && <Alert tone="danger">{formError}</Alert>}
          <Field label="Titolo" required>
            <TextInput value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} maxLength={160} />
          </Field>
          <Field label="Testo" required>
            <TextArea rows={5} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} />
          </Field>
          {commissions.length > 0 && (
            <Field
              label="Commissione"
              hint="Facoltativo: indica se l'avviso viene da una commissione."
            >
              <Select value={commissionId} onChange={(e) => setCommissionId(e.target.value)}>
                <option value="">Avviso generale</option>
                {commissions
                  .filter(
                    (c) =>
                      myCommissions.some((m) => m.slug === c.slug) ||
                      ["rettore", "formatore", "padre_spirituale", "vescovo"].includes(user?.profile.role ?? ""),
                  )
                  .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <Field label="Priorità">
            <Select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as Priority })}>
              {Object.entries(PRIORITY_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Allegato (facoltativo, max 5 MB)">
            <input
              type="file"
              className="field !py-1.5 text-xs"
              onChange={(e) => setForm({ ...form, file: e.target.files?.[0] ?? null })}
              accept=".pdf,.png,.jpg,.jpeg,.docx,.xlsx,.txt"
            />
          </Field>
        </div>
      </Modal>

      <Modal
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        title="Eliminare l'avviso?"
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
          <strong>{truncate(toDelete?.title ?? "", 80)}</strong> verrà rimosso per tutti.
        </p>
      </Modal>
    </div>
  );
}

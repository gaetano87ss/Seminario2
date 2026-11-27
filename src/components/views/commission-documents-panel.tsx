"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Download, FileText, Paperclip, Plus, Trash2, Upload } from "lucide-react";
import { useSession } from "@/components/session-provider";
import { Badge, Card, EmptyState, SectionHeader, SkeletonList } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Alert, Field, TextArea, TextInput } from "@/components/ui/form";
import { fetchCommissionDocuments } from "@/lib/queries";
import type { Commission, CommissionDocument } from "@/lib/types";
import { errorMessage, formatDateTimeIt, fullName, truncate } from "@/lib/utils";

const MAX_FILE = 20 * 1024 * 1024; // 20 MB
const BUCKET = "allegati";

/** Estensione leggibile e icona coerente col tipo di file. */
function fileKind(name: string, mime: string | null): string {
  const ext = name.split(".").pop()?.toUpperCase() ?? "FILE";
  if (mime === "application/pdf" || ext === "PDF") return "PDF";
  if (["DOC", "DOCX"].includes(ext)) return "DOCX";
  if (["XLS", "XLSX", "CSV"].includes(ext)) return "XLSX";
  if (["JPG", "JPEG", "PNG", "WEBP"].includes(ext)) return "IMG";
  return ext.slice(0, 4);
}

function sizeLabel(bytes: number | null): string {
  if (!bytes) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function CommissionDocumentsPanel({
  commissions,
  activeSlug,
  canManageActive,
}: {
  commissions: Commission[];
  activeSlug: string;
  canManageActive: boolean;
}) {
  const { supabase, user } = useSession();
  const [documents, setDocuments] = useState<CommissionDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [targetCommission, setTargetCommission] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [toDelete, setToDelete] = useState<CommissionDocument | null>(null);

  const role = user?.profile.role;
  const isRettore = role === "rettore";
  const canUploadHere = canManageActive || isRettore;

  const load = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    try {
      setDocuments(await fetchCommissionDocuments(supabase));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    // caricamento differito: evita setState sincrono nel corpo dell'effetto
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  const active = useMemo(() => commissions.find((c) => c.slug === activeSlug) ?? null, [commissions, activeSlug]);
  const mine = useMemo(
    () => documents.filter((d) => (active ? d.commission_id === active.id : false)),
    [documents, active],
  );

  function openUpload() {
    setFormError(null);
    setTitle("");
    setDescription("");
    setFile(null);
    setTargetCommission(active?.id ?? "");
    setOpen(true);
  }

  async function upload() {
    if (!supabase || !user) return;
    setFormError(null);
    if (title.trim().length < 3) return setFormError("Il titolo deve avere almeno 3 caratteri.");
    if (!file) return setFormError("Scegli il file da caricare.");
    if (file.size > MAX_FILE) return setFormError("Il file supera i 20 MB consentiti.");
    if (!targetCommission) return setFormError("Scegli la commissione a cui appartiene il documento.");

    setSaving(true);
    try {
      const safeName = file.name.replace(/[^\w.\-]+/g, "_");
      const path = `documenti/${targetCommission}/${Date.now()}-${safeName}`;
      const { error: upErr } = await supabase.storage.from(BUCKET).upload(path, file, { upsert: false });
      if (upErr) throw upErr;
      const { data: pub } = supabase.storage.from(BUCKET).getPublicUrl(path);

      const { error: insErr } = await supabase.from("commission_documents").insert({
        title: title.trim(),
        description: description.trim() || null,
        commission_id: targetCommission,
        file_url: pub.publicUrl,
        file_path: path,
        file_name: file.name,
        file_size: file.size,
        mime_type: file.type || null,
        uploaded_by: user.profile.id,
      });
      if (insErr) throw insErr;

      setOpen(false);
      await load();
    } catch (e) {
      setFormError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!supabase || !toDelete) return;
    setSaving(true);
    try {
      await supabase.storage.from(BUCKET).remove([toDelete.file_path]);
      const { error: err } = await supabase.from("commission_documents").delete().eq("id", toDelete.id);
      if (err) throw err;
      setToDelete(null);
      await load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  function canDelete(d: CommissionDocument): boolean {
    return isRettore || d.uploaded_by === user?.profile.id;
  }

  return (
    <Card>
      <SectionHeader
        title="Documenti"
        subtitle={active ? `PDF e altri file della commissione ${active.name}.` : "PDF e altri file delle commissioni."}
        icon={<FileText size={18} className="text-oro" />}
        action={
          canUploadHere ? (
            <Button size="sm" variant="ghost" icon={<Upload size={14} />} onClick={openUpload}>
              Carica
            </Button>
          ) : undefined
        }
      />

      {error && <Alert tone="danger">{error}</Alert>}
      {loading && <SkeletonList rows={2} />}

      {!loading && mine.length === 0 && (
        <EmptyState
          title="Nessun documento"
          description={
            canUploadHere
              ? "Carica qui il primo PDF della commissione."
              : "I documenti caricati dalla commissione compariranno qui."
          }
          icon={<Paperclip size={22} />}
        />
      )}

      <div className="space-y-1.5">
        {mine.map((d) => (
          <div key={d.id} className="flex items-start gap-2 rounded-lg border border-avorio-3 bg-[#fffdf8] px-2.5 py-2">
            <span className="mt-0.5 flex h-8 w-9 shrink-0 items-center justify-center rounded-md bg-amaranto/10 text-[0.6rem] font-bold text-amaranto">
              {fileKind(d.file_name, d.mime_type)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-notte">{d.title}</p>
              <p className="truncate text-[0.7rem] muted">
                {d.file_name}
                {d.file_size ? ` · ${sizeLabel(d.file_size)}` : ""}
              </p>
              {d.description && <p className="mt-0.5 text-xs muted">{truncate(d.description, 110)}</p>}
              <p className="mt-0.5 text-[0.65rem] text-ardesia-2">
                {d.profiles ? fullName(d.profiles) : "—"} · {formatDateTimeIt(d.created_at)}
              </p>
            </div>
            <div className="flex shrink-0 gap-0.5">
              <a
                href={d.file_url}
                target="_blank"
                rel="noreferrer"
                className="rounded-md p-1 text-ardesia hover:bg-avorio-2"
                aria-label={`Apri ${d.title}`}
              >
                <Download size={14} />
              </a>
              {canDelete(d) && (
                <button
                  className="rounded-md p-1 text-danger hover:bg-[#f9e3e1]"
                  onClick={() => setToDelete(d)}
                  aria-label={`Elimina ${d.title}`}
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {!canUploadHere && !isRettore && (
        <p className="mt-2 text-[0.7rem] muted">
          Possono caricare documenti i membri della commissione e il Rettore.
        </p>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Carica un documento"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Annulla
            </Button>
            <Button loading={saving} icon={!saving ? <Plus size={14} /> : undefined} onClick={() => void upload()}>
              Carica
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {formError && <Alert tone="danger">{formError}</Alert>}
          <Field label="Titolo" required hint="Come comparirà nell'elenco.">
            <TextInput value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Es. Sussidio Liturgia dicembre" />
          </Field>
          {isRettore && (
            <Field label="Commissione" required>
              <select
                className="field appearance-none pr-8"
                value={targetCommission}
                onChange={(e) => setTargetCommission(e.target.value)}
              >
                {commissions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label="File" required hint="PDF, Word, Excel o immagine · massimo 20 MB.">
            <div className="flex items-center gap-2">
              <input
                ref={inputRef}
                type="file"
                accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,image/*"
                className="hidden"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
              <Button size="sm" variant="ghost" icon={<Paperclip size={14} />} onClick={() => inputRef.current?.click()}>
                Scegli file
              </Button>
              <span className="min-w-0 truncate text-xs muted">{file ? file.name : "Nessun file selezionato"}</span>
            </div>
          </Field>
          <Field label="Descrizione">
            <TextArea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
          </Field>
          <p className="text-xs muted">
            Il file è visibile a tutti i membri del seminario, che possono aprirlo o scaricarlo dall&apos;app.
          </p>
        </div>
      </Modal>

      <Modal
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        title="Eliminare il documento?"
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
          <strong>{truncate(toDelete?.title ?? "", 80)}</strong> verrà rimosso anche dal collegamento al file.
        </p>
        <Badge tone="warn" className="mt-2">
          Operazione non annullabile
        </Badge>
      </Modal>
    </Card>
  );
}

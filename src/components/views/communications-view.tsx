"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Archive, ArrowUpRight, Pencil, Pin, Plus, Trash2 } from "lucide-react";
import { useSession } from "@/components/session-provider";
import { Badge, Card, EmptyState, SectionHeader, SkeletonList } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Alert, Field, Select, TextArea, TextInput, Tabs } from "@/components/ui/form";
import { fetchCommunications } from "@/lib/queries";
import type { Communication, CommunicationCategory, Priority } from "@/lib/types";
import { PRIORITY_LABELS, ROLE_LABELS } from "@/lib/constants";
import { canPublishCategory } from "@/lib/permissions";
import { errorMessage, formatDateTimeIt, relativeTimeIt, truncate } from "@/lib/utils";

interface Props {
  category: CommunicationCategory;
  title: string;
  subtitle: string;
}

interface FormState {
  id?: string;
  title: string;
  body: string;
  priority: Priority;
  pinned: boolean;
}

const EMPTY: FormState = { title: "", body: "", priority: "normale", pinned: false };

export function CommunicationsView({ category, title, subtitle }: Props) {
  const { supabase, user } = useSession();
  const [items, setItems] = useState<Communication[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [tab, setTab] = useState<"attive" | "archiviate">("attive");
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [toDelete, setToDelete] = useState<Communication | null>(null);

  const canWrite = canPublishCategory(user?.profile.role, category);

  const load = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchCommunications(supabase, category);
      setItems(data);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [supabase, category]);

  useEffect(() => {
    // caricamento differito: evita setState sincrono nel corpo dell'effetto
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  const visible = useMemo(() => items.filter((i) => (tab === "attive" ? !i.archived : i.archived)), [items, tab]);

  async function save() {
    if (!supabase || !user) return;
    setFormError(null);
    if (form.title.trim().length < 3) {
      setFormError("Il titolo deve avere almeno 3 caratteri.");
      return;
    }
    if (form.body.trim().length < 5) {
      setFormError("Il testo della comunicazione è troppo breve.");
      return;
    }
    setSaving(true);
    try {
      if (form.id) {
        const { error: err } = await supabase
          .from("communications")
          .update({
            title: form.title.trim(),
            body: form.body.trim(),
            priority: form.priority,
            pinned: form.pinned,
          })
          .eq("id", form.id);
        if (err) throw err;
      } else {
        const { error: err } = await supabase.from("communications").insert({
          category,
          title: form.title.trim(),
          body: form.body.trim(),
          priority: form.priority,
          pinned: form.pinned,
          author_id: user.profile.id,
        });
        if (err) throw err;
      }
      setFormOpen(false);
      setForm(EMPTY);
      await load();
    } catch (e) {
      setFormError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  async function toggleField(item: Communication, patch: Partial<Pick<Communication, "archived" | "pinned">>) {
    if (!supabase) return;
    setError(null);
    try {
      const { error: err } = await supabase.from("communications").update(patch).eq("id", item.id);
      if (err) throw err;
      await load();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  async function remove() {
    if (!supabase || !toDelete) return;
    setSaving(true);
    try {
      const { error: err } = await supabase.from("communications").delete().eq("id", toDelete.id);
      if (err) throw err;
      setToDelete(null);
      await load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <SectionHeader
        title={title}
        subtitle={subtitle}
        action={
          canWrite ? (
            <Button
              size="sm"
              icon={<Plus size={15} />}
              onClick={() => {
                setForm(EMPTY);
                setFormError(null);
                setFormOpen(true);
              }}
            >
              Nuova
            </Button>
          ) : undefined
        }
      />

      {error && <Alert tone="danger">{error}</Alert>}

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: "attive", label: "Attive", count: items.filter((i) => !i.archived).length },
          { value: "archiviate", label: "Archiviate", count: items.filter((i) => i.archived).length },
        ]}
      />

      {loading && <SkeletonList rows={3} />}

      {!loading && visible.length === 0 && (
        <EmptyState
          title={tab === "attive" ? "Nessuna comunicazione attiva" : "Archivio vuoto"}
          description={
            canWrite
              ? "Pubblica la prima comunicazione con il pulsante «Nuova»."
              : "Le comunicazioni pubblicate compariranno qui."
          }
        />
      )}

      <div className="space-y-3">
        {visible.map((item) => (
          <Card key={item.id} className={item.pinned ? "border-l-4 border-l-oro" : undefined}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  {item.pinned && (
                    <Badge tone="oro">
                      <Pin size={10} /> In evidenza
                    </Badge>
                  )}
                  <Badge tone={item.priority === "urgente" ? "danger" : item.priority === "importante" ? "warn" : "neutral"}>
                    {PRIORITY_LABELS[item.priority]}
                  </Badge>
                  {item.archived && <Badge tone="neutral">Archiviata</Badge>}
                </div>
                <h3 className="mt-1.5 font-display text-lg font-semibold leading-snug text-notte">{item.title}</h3>
                <p className="mt-1 whitespace-pre-line text-sm text-notte/85">{item.body}</p>
                <p className="mt-2 text-[0.7rem] text-ardesia-2">
                  {item.author ? `${item.author.first_name} ${item.author.last_name}` : "Autore"} ·{" "}
                  {ROLE_LABELS[item.author?.role ?? "seminarista"]} · {formatDateTimeIt(item.created_at)} (
                  {relativeTimeIt(item.created_at)})
                </p>
              </div>
            </div>

            {canWrite && (
              <div className="mt-3 flex flex-wrap gap-1.5 border-t border-avorio-3 pt-3">
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<Pencil size={13} />}
                  onClick={() => {
                    setForm({
                      id: item.id,
                      title: item.title,
                      body: item.body,
                      priority: item.priority,
                      pinned: item.pinned,
                    });
                    setFormError(null);
                    setFormOpen(true);
                  }}
                >
                  Modifica
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<Pin size={13} />}
                  onClick={() => void toggleField(item, { pinned: !item.pinned })}
                >
                  {item.pinned ? "Togli evidenza" : "Metti in evidenza"}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  icon={item.archived ? <ArrowUpRight size={13} /> : <Archive size={13} />}
                  onClick={() => void toggleField(item, { archived: !item.archived })}
                >
                  {item.archived ? "Ripristina" : "Archivia"}
                </Button>
                <Button size="sm" variant="ghost" icon={<Trash2 size={13} />} onClick={() => setToDelete(item)}>
                  Elimina
                </Button>
              </div>
            )}
          </Card>
        ))}
      </div>

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={form.id ? "Modifica comunicazione" : "Nuova comunicazione"}
        description={subtitle}
        footer={
          <>
            <Button variant="ghost" onClick={() => setFormOpen(false)}>
              Annulla
            </Button>
            <Button loading={saving} onClick={() => void save()}>
              {form.id ? "Salva modifiche" : "Pubblica"}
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
            <TextArea
              rows={7}
              value={form.body}
              onChange={(e) => setForm({ ...form, body: e.target.value })}
              placeholder="Scrivi la comunicazione ufficiale…"
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Priorità">
              <Select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as Priority })}>
                {Object.entries(PRIORITY_LABELS).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </Select>
            </Field>
            <label className="flex items-center gap-2 self-end rounded-lg border border-avorio-3 px-3 py-2.5 text-sm">
              <input
                type="checkbox"
                checked={form.pinned}
                onChange={(e) => setForm({ ...form, pinned: e.target.checked })}
                className="h-4 w-4 accent-[#7b1e3a]"
              />
              Metti in evidenza
            </label>
          </div>
        </div>
      </Modal>

      <Modal
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        title="Eliminare la comunicazione?"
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
          Stai per eliminare definitivamente <strong>{truncate(toDelete?.title ?? "", 80)}</strong>. L&apos;operazione non
          è reversibile; per conservarla usa invece «Archivia».
        </p>
      </Modal>
    </div>
  );
}

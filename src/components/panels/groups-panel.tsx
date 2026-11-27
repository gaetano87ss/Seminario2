"use client";

import { useCallback, useEffect, useState } from "react";
import { LogIn, LogOut, MessageSquare, Plus, Send, Trash2, Users } from "lucide-react";
import { useSession } from "@/components/session-provider";
import { Badge, Card, EmptyState, SkeletonList } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Alert, Field, Select, TextArea, TextInput } from "@/components/ui/form";
import { fetchCommissions, fetchGroupMessages, fetchGroups } from "@/lib/queries";
import type { Commission, Group, GroupMessage } from "@/lib/types";
import { COURSE_YEARS } from "@/lib/constants";
import { errorMessage, formatDateTimeIt, fullName, relativeTimeIt } from "@/lib/utils";

export function GroupsPanel() {
  const { supabase, user } = useSession();
  const [groups, setGroups] = useState<Group[]>([]);
  const [myGroupIds, setMyGroupIds] = useState<Set<string>>(new Set());
  const [commissions, setCommissions] = useState<Commission[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<GroupMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [msgLoading, setMsgLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [newGroup, setNewGroup] = useState<{ name: string; description: string; kind: Group["kind"]; commission_id: string; course_year: string }>({
    name: "",
    description: "",
    kind: "tematico",
    commission_id: "",
    course_year: "",
  });

  const load = useCallback(async () => {
    if (!supabase || !user) return;
    setLoading(true);
    setError(null);
    try {
      const [gs, comms, mine] = await Promise.all([
        fetchGroups(supabase),
        fetchCommissions(supabase),
        supabase.from("group_members").select("group_id").eq("user_id", user.profile.id),
      ]);
      if (mine.error) throw mine.error;
      setGroups(gs);
      setCommissions(comms);
      setMyGroupIds(new Set((mine.data ?? []).map((r) => r.group_id as string)));
      setActiveId((prev) => prev ?? gs[0]?.id ?? null);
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

  const active = groups.find((g) => g.id === activeId) ?? null;

  const loadMessages = useCallback(async () => {
    if (!supabase || !activeId) return;
    setMsgLoading(true);
    try {
      setMessages(await fetchGroupMessages(supabase, activeId));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setMsgLoading(false);
    }
  }, [supabase, activeId]);

  useEffect(() => {
    const t = setTimeout(() => void loadMessages(), 0);
    return () => clearTimeout(t);
  }, [loadMessages]);

  // Bacheca in tempo reale
  useEffect(() => {
    if (!supabase || !activeId) return;
    const channel = supabase
      .channel(`group_${activeId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "group_messages", filter: `group_id=eq.${activeId}` },
        () => void loadMessages(),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [supabase, activeId, loadMessages]);

  async function join(group: Group) {
    if (!supabase || !user) return;
    setError(null);
    const { error: err } = await supabase.from("group_members").insert({ group_id: group.id, user_id: user.profile.id });
    if (err) {
      setError(errorMessage(err));
      return;
    }
    await load();
  }

  async function leave(group: Group) {
    if (!supabase || !user) return;
    setError(null);
    const { error: err } = await supabase
      .from("group_members")
      .delete()
      .eq("group_id", group.id)
      .eq("user_id", user.profile.id);
    if (err) {
      setError(errorMessage(err));
      return;
    }
    await load();
  }

  async function send() {
    if (!supabase || !user || !active) return;
    const body = draft.trim();
    if (!body) return;
    setSending(true);
    try {
      const { error: err } = await supabase.from("group_messages").insert({
        group_id: active.id,
        author_id: user.profile.id,
        body,
      });
      if (err) throw err;
      setDraft("");
      await loadMessages();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSending(false);
    }
  }

  async function createGroup() {
    if (!supabase || !user) return;
    setCreateError(null);
    if (newGroup.name.trim().length < 3) return setCreateError("Indica un nome per il gruppo.");
    setSending(true);
    try {
      const { data, error: err } = await supabase
        .from("groups")
        .insert({
          name: newGroup.name.trim(),
          description: newGroup.description.trim() || null,
          kind: newGroup.kind,
          commission_id: newGroup.kind === "commissione" ? newGroup.commission_id || null : null,
          course_year: newGroup.kind === "anno" ? newGroup.course_year || null : null,
          created_by: user.profile.id,
        })
        .select("id")
        .single();
      if (err) throw err;
      await supabase.from("group_members").insert({ group_id: data.id, user_id: user.profile.id });
      setCreateOpen(false);
      setNewGroup({ name: "", description: "", kind: "tematico", commission_id: "", course_year: "" });
      setActiveId(data.id);
      await load();
    } catch (e) {
      setCreateError(errorMessage(e));
    } finally {
      setSending(false);
    }
  }

  const canPost = active && myGroupIds.has(active.id);

  return (
    <div className="space-y-3">
      {error && <Alert tone="danger">{error}</Alert>}

      <Button size="sm" icon={<Plus size={15} />} onClick={() => { setCreateError(null); setCreateOpen(true); }}>
        Nuovo gruppo
      </Button>

      {loading && <SkeletonList rows={2} />}
      {!loading && groups.length === 0 && (
        <EmptyState title="Nessun gruppo" description="Crea un gruppo di commissione, di anno o tematico." icon={<Users size={22} />} />
      )}

      <div className="grid gap-3 md:grid-cols-[minmax(0,15rem)_1fr]">
        <div className="space-y-1.5">
          {groups.map((g) => {
            const member = myGroupIds.has(g.id);
            return (
              <button
                key={g.id}
                onClick={() => setActiveId(g.id)}
                className={`w-full rounded-lg border px-3 py-2 text-left transition ${
                  activeId === g.id ? "border-notte bg-notte/[0.04]" : "border-avorio-3 bg-[#fffdf8] hover:bg-avorio-2/60"
                }`}
              >
                <p className="truncate text-sm font-semibold text-notte">{g.name}</p>
                <p className="truncate text-[0.7rem] muted">
                  {g.kind === "commissione" ? "Commissione" : g.kind === "anno" ? g.course_year ?? "Anno" : "Tematico"}
                  {member ? " · iscritto" : ""}
                </p>
              </button>
            );
          })}
        </div>

        <div className="min-w-0">
          {!active && <Card><p className="text-sm muted">Seleziona un gruppo.</p></Card>}
          {active && (
            <Card>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="font-display text-lg font-semibold text-notte">{active.name}</h3>
                  {active.description && <p className="text-xs muted">{active.description}</p>}
                  <div className="mt-1 flex items-center gap-2">
                    <Badge tone={myGroupIds.has(active.id) ? "ok" : "neutral"}>
                      {myGroupIds.has(active.id) ? "Iscritto" : "Non iscritto"}
                    </Badge>
                  </div>
                </div>
                {myGroupIds.has(active.id) ? (
                  <Button size="sm" variant="ghost" icon={<LogOut size={13} />} onClick={() => void leave(active)}>
                    Esci
                  </Button>
                ) : (
                  <Button size="sm" variant="ghost" icon={<LogIn size={13} />} onClick={() => void join(active)}>
                    Iscriviti
                  </Button>
                )}
              </div>

              <div className="mt-3 space-y-2 border-t border-avorio-3 pt-3">
                {msgLoading && <div className="skeleton h-12 w-full" />}
                {!msgLoading && messages.length === 0 && (
                  <p className="flex items-center gap-1.5 text-xs muted">
                    <MessageSquare size={12} /> Nessun messaggio nella bacheca.
                  </p>
                )}
                {messages.map((m) => (
                  <div key={m.id} className="rounded-lg bg-avorio-2 px-3 py-2">
                    <p className="text-[0.7rem] font-semibold text-notte">
                      {fullName(m.author)} <span className="font-normal text-ardesia-2">· {relativeTimeIt(m.created_at)}</span>
                    </p>
                    <p className="whitespace-pre-line text-sm text-notte/90">{m.body}</p>
                  </div>
                ))}
              </div>

              {canPost ? (
                <div className="mt-3 flex gap-2">
                  <TextInput
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder="Scrivi un messaggio…"
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        void send();
                      }
                    }}
                    maxLength={2000}
                  />
                  <Button loading={sending} onClick={() => void send()} icon={!sending ? <Send size={15} /> : undefined} aria-label="Invia">
                    Invia
                  </Button>
                </div>
              ) : (
                <p className="mt-3 text-xs muted">Iscriviti al gruppo per scrivere nella bacheca.</p>
              )}
            </Card>
          )}
        </div>
      </div>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Nuovo gruppo"
        footer={
          <>
            <Button variant="ghost" onClick={() => setCreateOpen(false)}>
              Annulla
            </Button>
            <Button loading={sending} onClick={() => void createGroup()}>
              Crea
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {createError && <Alert tone="danger">{createError}</Alert>}
          <Field label="Nome" required>
            <TextInput value={newGroup.name} onChange={(e) => setNewGroup({ ...newGroup, name: e.target.value })} />
          </Field>
          <Field label="Descrizione">
            <TextArea rows={2} value={newGroup.description} onChange={(e) => setNewGroup({ ...newGroup, description: e.target.value })} />
          </Field>
          <Field label="Tipo">
            <Select value={newGroup.kind} onChange={(e) => setNewGroup({ ...newGroup, kind: e.target.value as Group["kind"] })}>
              <option value="tematico">Tematico</option>
              <option value="commissione">Di commissione</option>
              <option value="anno">Di anno</option>
            </Select>
          </Field>
          {newGroup.kind === "commissione" && (
            <Field label="Commissione">
              <Select value={newGroup.commission_id} onChange={(e) => setNewGroup({ ...newGroup, commission_id: e.target.value })}>
                <option value="">—</option>
                {commissions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          {newGroup.kind === "anno" && (
            <Field label="Anno">
              <Select value={newGroup.course_year} onChange={(e) => setNewGroup({ ...newGroup, course_year: e.target.value })}>
                <option value="">—</option>
                {COURSE_YEARS.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <p className="text-[0.7rem] muted">Creato il {formatDateTimeIt(new Date().toISOString())} da te; potrai iscrivere altri membri dal gruppo.</p>
          <p className="sr-only">
            <Trash2 size={1} />
          </p>
        </div>
      </Modal>
    </div>
  );
}

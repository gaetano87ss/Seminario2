-- ============================================================================
-- SEMINARIO 2.0 - Migrazione 0005
-- Documenti delle commissioni + notifiche sul telefono per gli avvisi
-- Seminario Interdiocesano Regina Apostolorum - Ideazione e sviluppo: Gaetano Capuano
-- ============================================================================
-- Contenuto:
--   A. DOCUMENTI: PDF e altri file caricabili dalle commissioni (Liturgia,
--      Lavanderia, Canto e Musica, Cucina, ...) e dal Rettore.
--   B. AVVISI: ora li possono pubblicare anche le commissioni.
--   C. NOTIFICHE: tabella degli abbonamenti push, pronta per l'invio dal server.
-- ============================================================================

-- ===========================================================================
-- A. DOCUMENTI DELLE COMMISSIONI
-- ===========================================================================
create table if not exists public.commission_documents (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  commission_id uuid references public.commissions (id) on delete cascade,
  file_url text not null,
  file_path text not null,
  file_name text not null,
  file_size bigint,
  mime_type text,
  uploaded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists commission_documents_commission_idx
  on public.commission_documents (commission_id, created_at desc);

alter table public.commission_documents enable row level security;

drop policy if exists commission_documents_select on public.commission_documents;
create policy commission_documents_select on public.commission_documents
  for select to authenticated using (true);

-- Caricamento: membri della commissione; il Rettore su tutte; l'Équipe sui documenti generali
drop policy if exists commission_documents_insert on public.commission_documents;
create policy commission_documents_insert on public.commission_documents for insert to authenticated
  with check (
    uploaded_by = auth.uid() and (
      (commission_id is not null and public.can_manage_commission(commission_id))
      or (commission_id is null and coalesce(public.current_role() in ('rettore', 'formatore', 'padre_spirituale'), false))
    )
  );

drop policy if exists commission_documents_update on public.commission_documents;
create policy commission_documents_update on public.commission_documents for update to authenticated
  using (uploaded_by = auth.uid() or public.current_role() = 'rettore')
  with check (uploaded_by = auth.uid() or public.current_role() = 'rettore');

drop policy if exists commission_documents_delete on public.commission_documents;
create policy commission_documents_delete on public.commission_documents for delete to authenticated
  using (uploaded_by = auth.uid() or public.current_role() = 'rettore');

grant select, insert, update, delete on public.commission_documents to authenticated;

-- Storage: bucket "allegati" pubblico in lettura, file fino a 20 MB
insert into storage.buckets (id, name, public, file_size_limit)
values ('allegati', 'allegati', true, 20971520)
on conflict (id) do update set public = true, file_size_limit = 20971520;

drop policy if exists "documenti_caricamento" on storage.objects;
create policy "documenti_caricamento" on storage.objects for insert to authenticated
  with check (bucket_id = 'allegati');

drop policy if exists "documenti_modifica" on storage.objects;
create policy "documenti_modifica" on storage.objects for update to authenticated
  using (bucket_id = 'allegati' and owner = auth.uid())
  with check (bucket_id = 'allegati' and owner = auth.uid());

drop policy if exists "documenti_cancellazione" on storage.objects;
create policy "documenti_cancellazione" on storage.objects for delete to authenticated
  using (bucket_id = 'allegati' and (owner = auth.uid() or public.current_role() = 'rettore'));

drop policy if exists "documenti_lettura" on storage.objects;
create policy "documenti_lettura" on storage.objects for select
  using (bucket_id = 'allegati');

-- ===========================================================================
-- B. AVVISI PUBBLICABILI ANCHE DALLE COMMISSIONI
--    Chi è membro di una commissione può pubblicare un avviso "di commissione".
-- ===========================================================================
alter table public.notices
  add column if not exists commission_id uuid references public.commissions (id) on delete cascade;

create index if not exists notices_commission_idx on public.notices (commission_id, created_at desc);

drop policy if exists notices_insert on public.notices;
create policy notices_insert on public.notices for insert to authenticated
  with check (
    created_by = auth.uid() and (
      public.current_role() in ('rettore', 'formatore', 'padre_spirituale', 'vescovo')
      or (commission_id is not null and public.can_manage_commission(commission_id))
      or (group_id is not null and exists (
        select 1 from public.groups g where g.id = group_id and g.created_by = auth.uid()
      ))
    )
  );

-- ===========================================================================
-- C. NOTIFICHE SUL TELEFONO
--    Ogni dispositivo che attiva le notifiche salva qui il suo abbonamento.
-- ===========================================================================
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

-- Ognuno vede, crea ed elimina solo i propri abbonamenti
drop policy if exists push_subscriptions_select on public.push_subscriptions;
create policy push_subscriptions_select on public.push_subscriptions
  for select to authenticated using (user_id = auth.uid());

drop policy if exists push_subscriptions_insert on public.push_subscriptions;
create policy push_subscriptions_insert on public.push_subscriptions
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists push_subscriptions_update on public.push_subscriptions;
create policy push_subscriptions_update on public.push_subscriptions
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists push_subscriptions_delete on public.push_subscriptions;
create policy push_subscriptions_delete on public.push_subscriptions
  for delete to authenticated using (user_id = auth.uid());

grant select, insert, update, delete on public.push_subscriptions to authenticated;

-- ===========================================================================
-- D. REALTIME: gli avvisi arrivano subito, senza ricaricare la pagina
-- ===========================================================================
do $realtime$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      execute 'alter publication supabase_realtime add table public.notices';
    exception
      when duplicate_object then null;
    end;
  end if;
end
$realtime$;

comment on table public.commission_documents is
  'Documenti (PDF, fogli di calcolo, immagini) caricati dalle commissioni o dal Rettore.';
comment on table public.push_subscriptions is
  'Abbonamenti alle notifiche push del telefono: uno per dispositivo.';

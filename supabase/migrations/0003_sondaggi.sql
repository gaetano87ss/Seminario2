-- ============================================================================
-- SEMINARIO 2.0 - Migrazione 0003
-- Sondaggi: anche i seminaristi possono crearli, con riservatezza del voto
-- Seminario Interdiocesano di Catania - Ideazione e sviluppo: Gaetano Capuano
-- ============================================================================
-- Cosa cambia:
--  1. Ogni utente autenticato (seminaristi compresi) può creare un sondaggio.
--  2. Ognuno gestisce solo i propri sondaggi; il Rettore li gestisce tutti.
--  3. Se un sondaggio è ANONIMO, i singoli voti non sono più leggibili da
--     nessuno: si leggono solo i conteggi, tramite la funzione conteggi_sondaggio.
--     (Prima chiunque poteva leggere chi aveva votato cosa.)
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Creazione dei sondaggi aperta a tutti gli utenti autenticati
-- ---------------------------------------------------------------------------
drop policy if exists polls_insert on public.polls;
create policy polls_insert on public.polls for insert to authenticated
  with check (created_by = auth.uid());

drop policy if exists polls_update on public.polls;
create policy polls_update on public.polls for update to authenticated
  using (created_by = auth.uid() or public.current_role() = 'rettore')
  with check (created_by = auth.uid() or public.current_role() = 'rettore');

drop policy if exists polls_delete on public.polls;
create policy polls_delete on public.polls for delete to authenticated
  using (created_by = auth.uid() or public.current_role() = 'rettore');

-- Opzioni: le gestisce chi ha creato il sondaggio (o il Rettore)
drop policy if exists popts_insert on public.poll_options;
create policy popts_insert on public.poll_options for insert to authenticated
  with check (exists (
    select 1 from public.polls p
    where p.id = poll_id and (p.created_by = auth.uid() or public.current_role() = 'rettore')
  ));

drop policy if exists popts_delete on public.poll_options;
create policy popts_delete on public.poll_options for delete to authenticated
  using (exists (
    select 1 from public.polls p
    where p.id = poll_id and (p.created_by = auth.uid() or public.current_role() = 'rettore')
  ));

-- ---------------------------------------------------------------------------
-- 2. Riservatezza: il voto di un sondaggio anonimo non è leggibile
-- ---------------------------------------------------------------------------
create or replace function public.sondaggio_e_anonimo(p_poll_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select anonymous from public.polls where id = p_poll_id), false)
$$;

drop policy if exists pvotes_select on public.poll_votes;
create policy pvotes_select on public.poll_votes for select to authenticated
  using (user_id = auth.uid() or not public.sondaggio_e_anonimo(poll_id));

-- ---------------------------------------------------------------------------
-- 3. Conteggi leggibili da tutti, anche per i sondaggi anonimi
--    Restituisce: option_id, voti, partecipanti_totali
-- ---------------------------------------------------------------------------
create or replace function public.conteggi_sondaggio(p_poll_id uuid)
returns table (option_id uuid, voti bigint)
language sql
stable
security definer
set search_path = public
as $$
  select o.id as option_id,
         (select count(*)
            from public.poll_votes v
           where v.poll_id = p_poll_id and v.option_id = o.id) as voti
  from public.poll_options o
  where o.poll_id = p_poll_id
$$;

revoke all on function public.conteggi_sondaggio(uuid) from public;
grant execute on function public.conteggi_sondaggio(uuid) to authenticated;

-- Numero di partecipanti distinti (serve all'interfaccia per le percentuali)
create or replace function public.partecipanti_sondaggio(p_poll_id uuid)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select count(distinct v.user_id)::integer
  from public.poll_votes v
  where v.poll_id = p_poll_id
$$;

revoke all on function public.partecipanti_sondaggio(uuid) from public;
grant execute on function public.partecipanti_sondaggio(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Permessi di tabella (idempotenti)
-- ---------------------------------------------------------------------------
grant select, insert, update, delete on public.polls to authenticated;
grant select, insert, delete on public.poll_options to authenticated;
grant select, insert, delete on public.poll_votes to authenticated;

comment on function public.conteggi_sondaggio(uuid) is
  'Conteggio dei voti per opzione: unico modo per leggere i risultati di un sondaggio anonimo.';

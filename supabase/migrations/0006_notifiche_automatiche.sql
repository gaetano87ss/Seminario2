-- ============================================================================
-- SEMINARIO 2.0 - Migrazione 0006
-- Notifiche AUTOMATICHE sul telefono a ogni avviso pubblicato
-- Seminario Interdiocesano Regina Apostolorum - Ideazione e sviluppo: Gaetano Capuano
-- ============================================================================
-- Come funziona:
--   1. Viene inserito un avviso nella tabella `notices`
--   2. Il trigger `notify_avviso` chiama (via pg_net) la rotta /api/notify del sito
--   3. La rotta invia la notifica push a tutti i telefoni registrati
-- Nessun intervento manuale.
--
-- PRIMA DI ESEGUIRE, sostituisci i due valori qui sotto se servono:
--   - l'indirizzo del sito (se un giorno cambi dominio)
--   - il token, che deve essere UGUALE a NOTIFY_TOKEN su Vercel
-- ============================================================================

create extension if not exists pg_net with schema extensions;

create or replace function public.notify_avviso()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $fn$
declare
  v_base text := 'https://seminario2app.vercel.app';
  v_token text := 'seminario-notify-2026';
  v_autore text;
  v_corpo text;
  v_url text := '/comunicazione';
begin
  -- autore leggibile
  select trim(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, ''))
    into v_autore
  from public.profiles p
  where p.id = new.created_by;

  v_corpo := left(coalesce(new.body, ''), 160);

  -- chiamata alla rotta del sito (GET: più affidabile con i parametri)
  perform extensions.http_get(
    v_base || '/api/notify'
      || '?token=' || v_token
      || '&title=' || extensions.urlencode('Nuovo avviso: ' || coalesce(new.title, 'Comunicazione'))
      || '&body='  || extensions.urlencode(coalesce(v_autore || ' — ', '') || v_corpo)
      || '&url='   || extensions.urlencode(v_url)
  );

  return new;
exception
  when others then
    -- un problema di notifica non deve mai bloccare la pubblicazione dell'avviso
    return new;
end
$fn$;

drop trigger if exists notify_avviso on public.notices;
create trigger notify_avviso
  after insert on public.notices
  for each row execute function public.notify_avviso();

revoke all on function public.notify_avviso() from public;

-- ---------------------------------------------------------------------------
-- Registro delle notifiche inviate (utile per controllare che partano)
-- ---------------------------------------------------------------------------
create table if not exists public.notification_log (
  id uuid primary key default gen_random_uuid(),
  notice_id uuid references public.notices (id) on delete cascade,
  title text,
  status int,
  created_at timestamptz not null default now()
);

alter table public.notification_log enable row level security;

drop policy if exists notification_log_select on public.notification_log;
create policy notification_log_select on public.notification_log
  for select to authenticated using (true);

grant select on public.notification_log to authenticated;

comment on function public.notify_avviso() is
  'Chiama /api/notify del sito a ogni nuovo avviso, per inviare la notifica push a tutti i dispositivi.';

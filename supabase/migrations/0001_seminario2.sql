-- ============================================================================
-- SEMINARIO 2.0 - Schema completo
-- Seminario Interdiocesano di Catania
-- Ideazione e sviluppo software: Gaetano Capuano
--
-- Esegui questo file nel Supabase SQL Editor (una sola volta).
-- Contiene: tabelle, funzioni RPC, trigger, Row Level Security e dati iniziali.
-- ============================================================================

create extension if not exists pgcrypto;
create extension if not exists citext;

-- ---------------------------------------------------------------------------
-- 0. Helper condivisi
-- ---------------------------------------------------------------------------
create or replace function public.seminario_touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 1. PROFILI UTENTE E RUOLI
-- ---------------------------------------------------------------------------
create type public.user_role as enum (
  'seminarista',
  'seminarista_sviluppatore',
  'formatore',
  'padre_spirituale',
  'rettore',
  'vescovo'
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  first_name text not null,
  last_name text not null,
  diocese text not null,
  course_year text,
  role public.user_role not null default 'seminarista',
  phone text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index profiles_role_idx on public.profiles (role);
create index profiles_course_idx on public.profiles (course_year);

create trigger profiles_touch before update on public.profiles
for each row execute function public.seminario_touch_updated_at();

-- Registrazione: il profilo viene creato esclusivamente dalla funzione RPC
-- public.registra_utente (security definer), che valida la password di ruolo.
create or replace function public.profiles_block_self_insert()
returns trigger
language plpgsql
as $$
begin
  if current_setting('seminario.registration', true) is distinct from 'on' then
    raise exception 'Profilo non creato dal flusso di registrazione autorizzato';
  end if;
  return new;
end;
$$;

create trigger profiles_guard_insert before insert on public.profiles
for each row execute function public.profiles_block_self_insert();

-- ---------------------------------------------------------------------------
-- 2. COMMISSIONI (8 ufficiali)
-- ---------------------------------------------------------------------------
create table public.commissions (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create type public.commission_level as enum ('membro', 'responsabile');

create table public.commission_members (
  id uuid primary key default gen_random_uuid(),
  commission_id uuid not null references public.commissions (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  level public.commission_level not null default 'membro',
  created_at timestamptz not null default now(),
  unique (commission_id, user_id)
);

create index commission_members_user_idx on public.commission_members (user_id);

-- ---------------------------------------------------------------------------
-- 3. COMUNICAZIONI (Rettore, Padri Spirituali, Formatori)
-- ---------------------------------------------------------------------------
create table public.communications (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in ('rettore', 'padri_spirituali', 'formatore')),
  title text not null,
  body text not null,
  priority text not null default 'normale' check (priority in ('normale', 'importante', 'urgente')),
  pinned boolean not null default false,
  archived boolean not null default false,
  author_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index communications_category_idx on public.communications (category, archived, created_at desc);

create trigger communications_touch before update on public.communications
for each row execute function public.seminario_touch_updated_at();

-- ---------------------------------------------------------------------------
-- 4. ÉQUIPE FORMATIVA (riunioni riservate)
-- ---------------------------------------------------------------------------
create table public.equipe_formativa (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  meeting_date date not null,
  start_time time not null default '09:00',
  end_time time,
  place text not null,
  agenda text,
  notes text,
  status text not null default 'programmata' check (status in ('programmata', 'confermata', 'rinviata', 'conclusa', 'annullata')),
  created_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index equipe_date_idx on public.equipe_formativa (meeting_date);

create trigger equipe_touch before update on public.equipe_formativa
for each row execute function public.seminario_touch_updated_at();

-- ---------------------------------------------------------------------------
-- 5. LITURGIA E ORARI GIORNALIERI
-- ---------------------------------------------------------------------------
create table public.liturgy_days (
  id uuid primary key default gen_random_uuid(),
  day date not null unique,
  liturgical_time text,
  psalm_week text,
  celebration text,
  celebration_color text check (celebration_color in ('bianco', 'rosso', 'verde', 'viola', 'rosa', 'nero')),
  lodi text,
  ora_media text,
  vespri text,
  compieta text,
  notes text,
  extra_events text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger liturgy_touch before update on public.liturgy_days
for each row execute function public.seminario_touch_updated_at();

create table public.celebration_times (
  id uuid primary key default gen_random_uuid(),
  day date not null,
  kind text not null check (kind in ('s_messa', 'adorazione', 'rosario', 'meditazione', 'confessioni', 'altro')),
  title text,
  time time not null,
  place text,
  notes text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create index celebration_times_day_idx on public.celebration_times (day);

-- ---------------------------------------------------------------------------
-- 6. CALENDARIO EVENTI (con permessi per commissione)
-- ---------------------------------------------------------------------------
create table public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  event_date date not null,
  start_time time,
  end_time time,
  place text,
  kind text not null default 'comunitario' check (kind in ('comunitario', 'accademico', 'liturgico', 'commissione', 'formazione', 'altro')),
  commission_id uuid references public.commissions (id) on delete cascade,
  created_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index events_date_idx on public.events (event_date);
create index events_commission_idx on public.events (commission_id);

create trigger events_touch before update on public.events
for each row execute function public.seminario_touch_updated_at();

-- ---------------------------------------------------------------------------
-- 7. INCARICHI E TURNI
-- ---------------------------------------------------------------------------
create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  commission_id uuid references public.commissions (id) on delete cascade,
  assignee_id uuid references public.profiles (id) on delete set null,
  due_date date,
  status text not null default 'da_fare' check (status in ('da_fare', 'in_corso', 'completato')),
  created_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index assignments_commission_idx on public.assignments (commission_id);

create trigger assignments_touch before update on public.assignments
for each row execute function public.seminario_touch_updated_at();

-- ---------------------------------------------------------------------------
-- 8. GRUPPI, MESSAGGI, AVVISI, SONDAGGI
-- ---------------------------------------------------------------------------
create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  kind text not null default 'tematico' check (kind in ('commissione', 'anno', 'tematico')),
  commission_id uuid references public.commissions (id) on delete set null,
  course_year text,
  created_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.group_members (
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create table public.group_messages (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);

create index group_messages_group_idx on public.group_messages (group_id, created_at desc);

create table public.notices (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  priority text not null default 'normale' check (priority in ('normale', 'importante', 'urgente')),
  attachment_url text,
  group_id uuid references public.groups (id) on delete cascade,
  created_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.notice_reads (
  notice_id uuid not null references public.notices (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (notice_id, user_id)
);

create table public.polls (
  id uuid primary key default gen_random_uuid(),
  question text not null,
  description text,
  multiple_choice boolean not null default false,
  anonymous boolean not null default false,
  closes_at timestamptz,
  created_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.poll_options (
  id uuid primary key default gen_random_uuid(),
  poll_id uuid not null references public.polls (id) on delete cascade,
  label text not null,
  sort_order integer not null default 0
);

create table public.poll_votes (
  id uuid primary key default gen_random_uuid(),
  poll_id uuid not null references public.polls (id) on delete cascade,
  option_id uuid not null references public.poll_options (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (option_id, user_id)
);

create index poll_votes_poll_idx on public.poll_votes (poll_id);

-- ---------------------------------------------------------------------------
-- 9. CONFIGURAZIONE E SALUTE DEL SISTEMA
-- ---------------------------------------------------------------------------
create table public.app_settings (
  key text primary key,
  value_hash text,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);

create table public.system_health (
  id bigserial primary key,
  checked_at timestamptz not null default now(),
  source text not null default 'api',
  status text not null default 'ok',
  detail jsonb
);

create table public.error_logs (
  id bigserial primary key,
  message text not null,
  context jsonb,
  user_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 10. FUNZIONI DI SUPPORTO PER I PERMESSI (security definer, evita ricorsione RLS)
-- ---------------------------------------------------------------------------
create or replace function public.current_role()
returns public.user_role
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid() and is_active
$$;

create or replace function public.is_equipe_member()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.current_role() in ('vescovo', 'rettore', 'padre_spirituale', 'formatore'), false)
$$;

create or replace function public.can_manage_equipe()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.current_role() in ('vescovo', 'rettore'), false)
$$;

create or replace function public.is_commission_member(p_commission uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.commission_members cm
    where cm.commission_id = p_commission and cm.user_id = auth.uid()
  )
$$;

create or replace function public.can_manage_commission(p_commission uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_commission_member(p_commission)
     or coalesce(public.current_role() = 'rettore', false)
$$;

create or replace function public.is_group_member(p_group uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.group_members gm
    where gm.group_id = p_group and gm.user_id = auth.uid()
  )
$$;

-- Chi può pubblicare comunicazioni per una categoria
create or replace function public.can_publish_category(p_category text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select case p_category
    when 'rettore' then coalesce(public.current_role() = 'rettore', false)
    when 'padri_spirituali' then coalesce(public.current_role() in ('padre_spirituale', 'rettore'), false)
    when 'formatore' then coalesce(public.current_role() in ('formatore', 'rettore'), false)
    else false
  end
$$;

-- Liturgia: Padri Spirituali, Rettore, Formatori (responsabili Liturgia inclusi)
create or replace function public.can_manage_liturgy()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.current_role() in ('rettore', 'padre_spirituale', 'formatore'), false)
     or exists (
       select 1 from public.commission_members cm
       join public.commissions c on c.id = cm.commission_id
       where cm.user_id = auth.uid() and c.slug = 'liturgia' and cm.level = 'responsabile'
     )
$$;

-- ---------------------------------------------------------------------------
-- 11. REGISTRAZIONE (validazione server-side delle password di ruolo)
-- ---------------------------------------------------------------------------
create or replace function public.registra_utente(
  p_email text,
  p_password text,
  p_first_name text,
  p_last_name text,
  p_diocese text,
  p_course_year text,
  p_role public.user_role,
  p_role_password text,
  p_commissions jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  v_user_id uuid;
  v_setting_key text;
  v_hash text;
  v_item jsonb;
  v_level public.commission_level;
  v_commission uuid;
  v_created int := 0;
begin
  if coalesce(trim(p_email), '') = '' or p_password is null or length(p_password) < 8 then
    raise exception 'Email non valida o password troppo corta (minimo 8 caratteri).';
  end if;
  if coalesce(trim(p_first_name), '') = '' or coalesce(trim(p_last_name), '') = '' then
    raise exception 'Nome e cognome sono obbligatori.';
  end if;
  if coalesce(trim(p_diocese), '') = '' then
    raise exception 'La diocesi è obbligatoria.';
  end if;
  if exists (select 1 from public.profiles where lower(email) = lower(trim(p_email))) then
    raise exception 'Esiste già un account registrato con questa email.';
  end if;

  -- Password di ruolo: solo se il ruolo la richiede
  v_setting_key := case p_role
    when 'vescovo' then 'role_password_vescovo'
    when 'rettore' then 'role_password_rettore'
    when 'formatore' then 'role_password_formatore'
    when 'padre_spirituale' then 'role_password_padre_spirituale'
    when 'seminarista_sviluppatore' then 'role_password_sviluppatore'
    else null
  end;

  if v_setting_key is not null then
    select value_hash into v_hash from public.app_settings where key = v_setting_key;
    if v_hash is null then
      raise exception 'Password di ruolo non configurata: contatta il Rettore.';
    end if;
    if coalesce(p_role_password, '') = '' then
      raise exception 'La password di ruolo è obbligatoria per il ruolo selezionato.';
    end if;
    if crypt(p_role_password, v_hash) <> v_hash then
      raise exception 'Password di ruolo non valida.';
    end if;
  end if;

  -- Creazione dell'account in auth.users
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change, email_change_token_new
  ) values (
    '00000000-0000-0000-0000-000000000000',
    gen_random_uuid(),
    'authenticated',
    'authenticated',
    lower(trim(p_email)),
    crypt(p_password, gen_salt('bf', 10)),
    now(),
    jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email')),
    jsonb_build_object('first_name', p_first_name, 'last_name', p_last_name),
    now(), now(),
    '', '', '', ''
  ) returning id into v_user_id;

  insert into auth.identities (
    id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at
  ) values (
    gen_random_uuid(), v_user_id, v_user_id::text, 'email',
    jsonb_build_object('sub', v_user_id::text, 'email', lower(trim(p_email)), 'email_verified', true),
    now(), now(), now()
  );

  perform set_config('seminario.registration', 'on', true);

  insert into public.profiles (id, email, first_name, last_name, diocese, course_year, role)
  values (
    v_user_id,
    lower(trim(p_email)),
    trim(p_first_name),
    trim(p_last_name),
    trim(p_diocese),
    nullif(trim(coalesce(p_course_year, '')), ''),
    p_role
  );

  perform set_config('seminario.registration', 'off', true);

  -- Appartenenza alle commissioni
  if p_commissions is not null and jsonb_typeof(p_commissions) = 'array' then
    for v_item in select * from jsonb_array_elements(p_commissions) loop
      select id into v_commission from public.commissions where slug = v_item ->> 'slug';
      continue when v_commission is null;
      v_level := coalesce(nullif(v_item ->> 'level', ''), 'membro')::public.commission_level;
      insert into public.commission_members (commission_id, user_id, level)
      values (v_commission, v_user_id, v_level)
      on conflict (commission_id, user_id) do update set level = excluded.level;
      v_created := v_created + 1;
    end loop;
  end if;

  return jsonb_build_object('user_id', v_user_id, 'commissions', v_created);
exception
  when others then
    perform set_config('seminario.registration', 'off', true);
    raise;
end;
$$;

revoke all on function public.registra_utente(text, text, text, text, text, text, public.user_role, text, jsonb) from public;
grant execute on function public.registra_utente(text, text, text, text, text, text, public.user_role, text, jsonb) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 12. GESTIONE PASSWORD DI RUOLO (Rettore / Sviluppatore)
-- ---------------------------------------------------------------------------
create or replace function public.aggiorna_password_ruolo(p_key text, p_new_password text)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_role public.user_role := public.current_role();
  v_allowed boolean := false;
begin
  if v_role is null then
    raise exception 'Utente non autenticato.';
  end if;
  if length(coalesce(p_new_password, '')) < 6 then
    raise exception 'La nuova password deve avere almeno 6 caratteri.';
  end if;

  if p_key = 'role_password_rettore' then
    v_allowed := v_role = 'rettore';
  elsif p_key = 'role_password_sviluppatore' then
    v_allowed := v_role = 'seminarista_sviluppatore';
  end if;

  if not v_allowed then
    raise exception 'Non hai i permessi per modificare questa password di ruolo.';
  end if;

  insert into public.app_settings (key, value_hash, updated_by, updated_at)
  values (p_key, crypt(p_new_password, gen_salt('bf', 10)), auth.uid(), now())
  on conflict (key) do update
    set value_hash = excluded.value_hash,
        updated_by = excluded.updated_by,
        updated_at = excluded.updated_at;
end;
$$;

revoke all on function public.aggiorna_password_ruolo(text, text) from public;
grant execute on function public.aggiorna_password_ruolo(text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 13. ELIMINAZIONE UTENTE (solo Rettore)
-- ---------------------------------------------------------------------------
create or replace function public.elimina_utente(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if coalesce(public.current_role() = 'rettore', false) is not true then
    raise exception 'Operazione riservata esclusivamente al Rettore.';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'Il Rettore non può eliminare il proprio account.';
  end if;
  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'Utente inesistente.';
  end if;

  -- Rimozione pulita delle appartenenze e dei dati collegati
  delete from public.commission_members where user_id = p_user_id;
  delete from public.group_members where user_id = p_user_id;
  delete from public.group_messages where author_id = p_user_id;
  delete from public.notice_reads where user_id = p_user_id;
  delete from public.poll_votes where user_id = p_user_id;
  update public.assignments set assignee_id = null where assignee_id = p_user_id;

  delete from auth.users where id = p_user_id; -- cascade su profiles e contenuti autore
end;
$$;

revoke all on function public.elimina_utente(uuid) from public;
grant execute on function public.elimina_utente(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 14. SONDAGGI (conteggio e voto)
-- ---------------------------------------------------------------------------
create or replace function public.vota_sondaggio(p_poll_id uuid, p_option_ids uuid[])
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_poll public.polls;
  v_opt uuid;
begin
  if auth.uid() is null then
    raise exception 'Utente non autenticato.';
  end if;
  select * into v_poll from public.polls where id = p_poll_id;
  if v_poll is null then
    raise exception 'Sondaggio inesistente.';
  end if;
  if v_poll.closes_at is not null and v_poll.closes_at < now() then
    raise exception 'Sondaggio chiuso.';
  end if;
  if p_option_ids is null or array_length(p_option_ids, 1) is null then
    raise exception 'Seleziona almeno un''opzione.';
  end if;
  if not v_poll.multiple_choice and array_length(p_option_ids, 1) > 1 then
    raise exception 'Questo sondaggio ammette una sola risposta.';
  end if;

  delete from public.poll_votes where poll_id = p_poll_id and user_id = auth.uid();

  foreach v_opt in array p_option_ids loop
    if not exists (select 1 from public.poll_options where id = v_opt and poll_id = p_poll_id) then
      raise exception 'Opzione non valida per questo sondaggio.';
    end if;
    insert into public.poll_votes (poll_id, option_id, user_id)
    values (p_poll_id, v_opt, auth.uid())
    on conflict do nothing;
  end loop;
end;
$$;

revoke all on function public.vota_sondaggio(uuid, uuid[]) from public;
grant execute on function public.vota_sondaggio(uuid, uuid[]) to authenticated;

-- ---------------------------------------------------------------------------
-- 15. SALUTE DEL SISTEMA
-- ---------------------------------------------------------------------------
create or replace function public.registra_health(p_source text default 'api')
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count int;
begin
  select count(*) into v_count from public.profiles;
  insert into public.system_health (source, status, detail)
  values (coalesce(p_source, 'api'), 'ok', jsonb_build_object('profiles', v_count));
  delete from public.system_health where checked_at < now() - interval '90 days';
  return jsonb_build_object('status', 'ok', 'checked_at', now(), 'profiles', v_count);
end;
$$;

revoke all on function public.registra_health(text) from public;
grant execute on function public.registra_health(text) to anon, authenticated;

create or replace function public.registra_errore(p_message text, p_context jsonb default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.error_logs (message, context, user_id)
  values (left(coalesce(p_message, 'errore sconosciuto'), 2000), p_context, auth.uid());
  delete from public.error_logs where created_at < now() - interval '60 days';
end;
$$;

grant execute on function public.registra_errore(text, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- 16. ROW LEVEL SECURITY
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.commissions enable row level security;
alter table public.commission_members enable row level security;
alter table public.communications enable row level security;
alter table public.equipe_formativa enable row level security;
alter table public.liturgy_days enable row level security;
alter table public.celebration_times enable row level security;
alter table public.events enable row level security;
alter table public.assignments enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.group_messages enable row level security;
alter table public.notices enable row level security;
alter table public.notice_reads enable row level security;
alter table public.polls enable row level security;
alter table public.poll_options enable row level security;
alter table public.poll_votes enable row level security;
alter table public.app_settings enable row level security;
alter table public.system_health enable row level security;
alter table public.error_logs enable row level security;

-- profiles: ognuno legge tutti i profili attivi (anagrafica della comunità);
-- ognuno modifica solo il proprio; il Rettore gestisce tutti.
create policy profiles_select on public.profiles for select to authenticated
  using (true);
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
create policy profiles_update_rettore on public.profiles for update to authenticated
  using (public.current_role() = 'rettore') with check (public.current_role() = 'rettore');
create policy profiles_delete_rettore on public.profiles for delete to authenticated
  using (public.current_role() = 'rettore');

-- Impedisce a chi non è Rettore di cambiare il proprio ruolo
create or replace function public.profiles_guard_role_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.role is distinct from old.role and coalesce(public.current_role() = 'rettore', false) is not true then
    raise exception 'Il ruolo può essere modificato solo dal Rettore.';
  end if;
  if new.is_active is distinct from old.is_active and coalesce(public.current_role() = 'rettore', false) is not true then
    raise exception 'Lo stato dell''utente può essere modificato solo dal Rettore.';
  end if;
  return new;
end;
$$;

create trigger profiles_guard_role before update on public.profiles
for each row execute function public.profiles_guard_role_change();

-- commissions: lettura a tutti, scrittura solo Rettore
create policy commissions_select on public.commissions for select to authenticated using (true);
create policy commissions_write on public.commissions for all to authenticated
  using (public.current_role() = 'rettore') with check (public.current_role() = 'rettore');

-- commission_members: lettura a tutti; il Rettore gestisce tutto;
-- i membri gestiscono l'appartenenza alla propria commissione.
create policy cm_select on public.commission_members for select to authenticated using (true);
create policy cm_insert on public.commission_members for insert to authenticated
  with check (public.can_manage_commission(commission_id));
create policy cm_update on public.commission_members for update to authenticated
  using (public.can_manage_commission(commission_id)) with check (public.can_manage_commission(commission_id));
create policy cm_delete on public.commission_members for delete to authenticated
  using (public.can_manage_commission(commission_id));

-- communications: lettura a tutti; scrittura secondo categoria
create policy comm_select on public.communications for select to authenticated using (true);
create policy comm_insert on public.communications for insert to authenticated
  with check (author_id = auth.uid() and public.can_publish_category(category));
create policy comm_update on public.communications for update to authenticated
  using (public.can_publish_category(category)) with check (public.can_publish_category(category));
create policy comm_delete on public.communications for delete to authenticated
  using (public.can_publish_category(category) or public.current_role() = 'rettore');

-- equipe_formativa: riservata a Vescovo, Rettore, Padri Spirituali, Formatori
create policy equipe_select on public.equipe_formativa for select to authenticated
  using (public.is_equipe_member());
create policy equipe_insert on public.equipe_formativa for insert to authenticated
  with check (created_by = auth.uid() and public.can_manage_equipe());
create policy equipe_update on public.equipe_formativa for update to authenticated
  using (public.can_manage_equipe()) with check (public.can_manage_equipe());
create policy equipe_delete on public.equipe_formativa for delete to authenticated
  using (public.can_manage_equipe());

-- liturgia: lettura a tutti, scrittura a Padri Spirituali/Rettore/Formatori/Resp. Liturgia
create policy liturgy_select on public.liturgy_days for select to authenticated using (true);
create policy liturgy_write on public.liturgy_days for all to authenticated
  using (public.can_manage_liturgy()) with check (public.can_manage_liturgy());

create policy times_select on public.celebration_times for select to authenticated using (true);
create policy times_write on public.celebration_times for all to authenticated
  using (public.can_manage_liturgy()) with check (public.can_manage_liturgy());

-- events: lettura a tutti; eventi di commissione solo dai membri della commissione;
-- eventi comunitari da Rettore/Formatori/Padri Spirituali.
create policy events_select on public.events for select to authenticated using (true);
create policy events_insert on public.events for insert to authenticated
  with check (
    created_by = auth.uid() and (
      (commission_id is not null and public.can_manage_commission(commission_id))
      or (commission_id is null and public.current_role() in ('rettore', 'formatore', 'padre_spirituale'))
    )
  );
create policy events_update on public.events for update to authenticated
  using (
    (commission_id is not null and public.can_manage_commission(commission_id))
    or (commission_id is null and public.current_role() in ('rettore', 'formatore', 'padre_spirituale'))
  )
  with check (
    (commission_id is not null and public.can_manage_commission(commission_id))
    or (commission_id is null and public.current_role() in ('rettore', 'formatore', 'padre_spirituale'))
  );
create policy events_delete on public.events for delete to authenticated
  using (
    (commission_id is not null and public.can_manage_commission(commission_id))
    or (commission_id is null and public.current_role() in ('rettore', 'formatore', 'padre_spirituale'))
  );

-- assignments: lettura a tutti (compreso il Vescovo); scrittura sulla propria commissione
create policy assignments_select on public.assignments for select to authenticated using (true);
create policy assignments_write on public.assignments for all to authenticated
  using (
    (commission_id is not null and public.can_manage_commission(commission_id))
    or (commission_id is null and public.current_role() = 'rettore')
  )
  with check (
    created_by = auth.uid() and (
      (commission_id is not null and public.can_manage_commission(commission_id))
      or (commission_id is null and public.current_role() = 'rettore')
    )
  );

-- groups
create policy groups_select on public.groups for select to authenticated
  using (public.current_role() in ('rettore', 'formatore', 'padre_spirituale') or public.is_group_member(id) or created_by = auth.uid());
create policy groups_insert on public.groups for insert to authenticated
  with check (created_by = auth.uid());
create policy groups_update on public.groups for update to authenticated
  using (created_by = auth.uid() or public.current_role() = 'rettore')
  with check (created_by = auth.uid() or public.current_role() = 'rettore');
create policy groups_delete on public.groups for delete to authenticated
  using (created_by = auth.uid() or public.current_role() = 'rettore');

create policy gm_select on public.group_members for select to authenticated
  using (public.is_group_member(group_id) or public.current_role() in ('rettore', 'formatore', 'padre_spirituale')
         or exists (select 1 from public.groups g where g.id = group_id and g.created_by = auth.uid()));
create policy gm_insert on public.group_members for insert to authenticated
  with check (user_id = auth.uid()
    or exists (select 1 from public.groups g where g.id = group_id and g.created_by = auth.uid())
    or public.current_role() = 'rettore');
create policy gm_delete on public.group_members for delete to authenticated
  using (user_id = auth.uid()
    or exists (select 1 from public.groups g where g.id = group_id and g.created_by = auth.uid())
    or public.current_role() = 'rettore');

create policy gmsg_select on public.group_messages for select to authenticated
  using (public.is_group_member(group_id) or public.current_role() in ('rettore', 'formatore', 'padre_spirituale'));
create policy gmsg_insert on public.group_messages for insert to authenticated
  with check (author_id = auth.uid() and public.is_group_member(group_id));
create policy gmsg_delete on public.group_messages for delete to authenticated
  using (author_id = auth.uid() or public.current_role() = 'rettore');

-- notices
create policy notices_select on public.notices for select to authenticated using (true);
create policy notices_insert on public.notices for insert to authenticated
  with check (created_by = auth.uid() and (
    public.current_role() in ('rettore', 'formatore', 'padre_spirituale', 'vescovo')
    or (group_id is not null and exists (select 1 from public.groups g where g.id = group_id and g.created_by = auth.uid()))
  ));
create policy notices_update on public.notices for update to authenticated
  using (created_by = auth.uid() or public.current_role() = 'rettore')
  with check (created_by = auth.uid() or public.current_role() = 'rettore');
create policy notices_delete on public.notices for delete to authenticated
  using (created_by = auth.uid() or public.current_role() = 'rettore');

create policy nreads_select on public.notice_reads for select to authenticated using (true);
create policy nreads_insert on public.notice_reads for insert to authenticated with check (user_id = auth.uid());
create policy nreads_delete on public.notice_reads for delete to authenticated using (user_id = auth.uid());

-- polls
create policy polls_select on public.polls for select to authenticated using (true);
create policy polls_insert on public.polls for insert to authenticated
  with check (created_by = auth.uid() and public.current_role() in ('rettore', 'formatore', 'padre_spirituale'));
create policy polls_update on public.polls for update to authenticated
  using (created_by = auth.uid() or public.current_role() = 'rettore')
  with check (created_by = auth.uid() or public.current_role() = 'rettore');
create policy polls_delete on public.polls for delete to authenticated
  using (created_by = auth.uid() or public.current_role() = 'rettore');

create policy popts_select on public.poll_options for select to authenticated using (true);
create policy popts_insert on public.poll_options for insert to authenticated
  with check (exists (select 1 from public.polls p where p.id = poll_id and (p.created_by = auth.uid() or public.current_role() = 'rettore')));
create policy popts_delete on public.poll_options for delete to authenticated
  using (exists (select 1 from public.polls p where p.id = poll_id and (p.created_by = auth.uid() or public.current_role() = 'rettore')));

create policy pvotes_select on public.poll_votes for select to authenticated
  using (true); -- il dettaglio del voto anonimo è filtrato lato applicazione; il conteggio è pubblico
create policy pvotes_insert on public.poll_votes for insert to authenticated with check (user_id = auth.uid());
create policy pvotes_delete on public.poll_votes for delete to authenticated using (user_id = auth.uid());

-- app_settings: nessun accesso diretto; solo via RPC
create policy settings_none on public.app_settings for select to authenticated
  using (public.current_role() = 'seminarista_sviluppatore');

-- system_health / error_logs: solo sviluppatore
create policy health_select on public.system_health for select to authenticated
  using (public.current_role() in ('seminarista_sviluppatore', 'rettore'));
create policy health_insert on public.system_health for insert to authenticated with check (true);
create policy errors_select on public.error_logs for select to authenticated
  using (public.current_role() in ('seminarista_sviluppatore', 'rettore'));
create policy errors_insert on public.error_logs for insert to authenticated with check (true);

-- ---------------------------------------------------------------------------
-- 17. DATI INIZIALI
-- ---------------------------------------------------------------------------
insert into public.commissions (slug, name, description, sort_order) values
  ('sacrestia', 'Sacrestia', 'Preparazione delle celebrazioni e cura degli arredi sacri', 1),
  ('liturgia', 'Liturgia', 'Animazione liturgica, sussidi e calendario delle celebrazioni', 2),
  ('aree-comuni', 'Aree Comuni', 'Cura e ordine degli spazi comuni del Seminario', 3),
  ('lavanderia', 'Lavanderia', 'Gestione del servizio lavanderia e guardaroba', 4),
  ('cucina', 'Cucina', 'Servizio cucina, refezione e turni di servizio', 5),
  ('tempo-libero-cultura', 'Organizzazione Tempo Libero e Cultura', 'Iniziative culturali, ricreative e uscite', 6),
  ('mezzi-trasporto', 'Mezzi di Trasporto', 'Gestione dei mezzi e degli spostamenti comunitari', 7),
  ('musica-canto', 'Musica e Canto', 'Coro, animazione musicale e strumenti', 8)
on conflict (slug) do nothing;

-- Password di ruolo iniziali (hash bcrypt, mai in chiaro)
-- Vescovo: Eccellenza · Rettore: Rettore1 · Formatore: Formatore1
-- Padre Spirituale: Formatore2 · Sviluppatore: astronotus87
insert into public.app_settings (key, value_hash) values
  ('role_password_vescovo', crypt('Eccellenza', gen_salt('bf', 10))),
  ('role_password_rettore', crypt('Rettore1', gen_salt('bf', 10))),
  ('role_password_formatore', crypt('Formatore1', gen_salt('bf', 10))),
  ('role_password_padre_spirituale', crypt('Formatore2', gen_salt('bf', 10))),
  ('role_password_sviluppatore', crypt('astronotus87', gen_salt('bf', 10)))
on conflict (key) do nothing;

-- Bucket Storage per gli allegati degli avvisi
insert into storage.buckets (id, name, public)
values ('allegati', 'allegati', true)
on conflict (id) do nothing;

create policy "allegati_lettura" on storage.objects for select
  using (bucket_id = 'allegati');
create policy "allegati_caricamento" on storage.objects for insert to authenticated
  with check (bucket_id = 'allegati');

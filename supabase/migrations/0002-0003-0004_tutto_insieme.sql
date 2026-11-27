-- ============================================================================
-- SEMINARIO 2.0 - Script unico (migrazioni 0002 + 0003 + 0004)
-- Seminario Interdiocesano Regina Apostolorum - Gaetano Capuano
-- Istruzioni: Supabase > SQL Editor > New query > incolla tutto > Run
-- ============================================================================

-- ============================================================================
-- SEMINARIO 2.0 - Migrazione 0002
-- Incarico speciale "Cucù" + iscrizione libera alle commissioni
-- Seminario Interdiocesano di Catania - Ideazione e sviluppo: Gaetano Capuano
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. INCARICHI SPECIALI (oggi: Cucù)
--    Un incarico speciale è un compito trasversale che non appartiene a una
--    delle 8 commissioni. Il seminarista lo seleziona in registrazione e il
--    suo nome compare automaticamente nella sezione dedicata.
-- ---------------------------------------------------------------------------
create table if not exists public.special_assignments (
  key text primary key,
  label text not null,
  description text,
  user_id uuid references public.profiles (id) on delete cascade,
  updated_at timestamptz not null default now()
);

alter table public.special_assignments enable row level security;

-- Lettura a tutti gli utenti autenticati (serve per mostrare il responsabile)
drop policy if exists special_assignments_select on public.special_assignments;
create policy special_assignments_select on public.special_assignments
  for select to authenticated using (true);

-- Scrittura: Rettore, Vescovo e Sviluppatore (per correggere un incarico)
drop policy if exists special_assignments_write on public.special_assignments;
create policy special_assignments_write on public.special_assignments
  for all to authenticated
  using (coalesce(public.current_role() in ('rettore', 'vescovo', 'seminarista_sviluppatore'), false))
  with check (coalesce(public.current_role() in ('rettore', 'vescovo', 'seminarista_sviluppatore'), false));

-- Seed dell'incarico Cucù (senza responsabile finché qualcuno non lo sceglie)
insert into public.special_assignments (key, label, description)
values (
  'cucu',
  'Cucù',
  'Ricorda ogni mattina, su WhatsApp, compleanni e anniversari delle diocesi.'
)
on conflict (key) do nothing;

-- Permessi di tabella
grant select on public.special_assignments to authenticated;
grant insert, update, delete on public.special_assignments to authenticated;

-- ---------------------------------------------------------------------------
-- 2. REGISTRAZIONE: il flag Cucù viene letto dalla RPC
--    La funzione registra_utente accetta p_special jsonb (es. {"cucu": true})
--    e scrive l'incarico in modo atomico, insieme a profilo e commissioni.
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
  p_commissions jsonb default '[]'::jsonb,
  p_special jsonb default '{}'::jsonb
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
  v_special_key text;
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

  -- Incarichi speciali (es. Cucù): solo seminaristi e sviluppatori
  if p_special is not null and jsonb_typeof(p_special) = 'object'
     and p_role in ('seminarista', 'seminarista_sviluppatore') then
    for v_special_key in select jsonb_object_keys(p_special) loop
      continue when coalesce((p_special ->> v_special_key)::boolean, false) is not true;
      update public.special_assignments
         set user_id = v_user_id, updated_at = now()
       where key = v_special_key;
    end loop;
  end if;

  return jsonb_build_object('user_id', v_user_id, 'commissions', v_created);
exception
  when others then
    perform set_config('seminario.registration', 'off', true);
    raise;
end;
$$;

revoke all on function public.registra_utente(text, text, text, text, text, text, public.user_role, text, jsonb, jsonb) from public;
grant execute on function public.registra_utente(text, text, text, text, text, text, public.user_role, text, jsonb, jsonb) to anon, authenticated;

-- Mantiene compatibile la vecchia firma a 9 argomenti (se presente)
do $compat$
begin
  if exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'registra_utente'
      and p.pronargs = 9
  ) then
    execute 'drop function public.registra_utente(text, text, text, text, text, text, public.user_role, text, jsonb)';
  end if;
end
$compat$;

-- ---------------------------------------------------------------------------
-- 3. ISCRIZIONE LIBERA ALLE COMMISSIONI
--    Ogni utente autenticato può aggiungere o togliere SOLO la propria
--    appartenenza (livello sempre "membro"). Rettore e responsabili di
--    commissione continuano a gestire tutti, tramite can_manage_commission().
-- ---------------------------------------------------------------------------
create or replace function public.is_self_member(p_commission uuid)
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

drop policy if exists cm_insert on public.commission_members;
create policy cm_insert on public.commission_members for insert to authenticated
  with check (
    public.can_manage_commission(commission_id)
    or (user_id = auth.uid() and level = 'membro')
  );

drop policy if exists cm_delete on public.commission_members;
create policy cm_delete on public.commission_members for delete to authenticated
  using (
    public.can_manage_commission(commission_id)
    or user_id = auth.uid()
  );

-- Il livello si cambia solo con i permessi di gestione
drop policy if exists cm_update on public.commission_members;
create policy cm_update on public.commission_members for update to authenticated
  using (public.can_manage_commission(commission_id))
  with check (public.can_manage_commission(commission_id));

-- Permessi di tabella (idempotente)
grant select, insert, update, delete on public.commission_members to authenticated;

-- ---------------------------------------------------------------------------
-- 4. NOTA DI SICUREZZA: nessun altro permesso viene allargato
-- ---------------------------------------------------------------------------
comment on table public.special_assignments is
  'Incarichi trasversali (es. Cucù): un solo responsabile per chiave, selezionabile in registrazione.';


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


-- ============================================================================
-- SEMINARIO 2.0 - Migrazione 0004
-- Orario settimanale ricorrente: la "routine fissa" della comunità
-- Seminario Interdiocesano di Catania - Ideazione e sviluppo: Gaetano Capuano
-- ============================================================================
-- Idea: l'orario della casa è una griglia settimanale fissa (ogni giorno della
-- settimana con i suoi appuntamenti: Lodi 7:00, S. Messa 7:30, ...).
-- Il Rettore la imposta una volta; ogni settimana si ripete da sola.
-- Quando qualcosa cambia in un giorno preciso, si crea un'ECCEZIONE datata,
-- che vale solo per quella data e non tocca la routine.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. GRIGLIA SETTIMANALE (weekday 1 = lunedì ... 7 = domenica)
-- ---------------------------------------------------------------------------
create table if not exists public.schedule_templates (
  id uuid primary key default gen_random_uuid(),
  weekday smallint not null check (weekday between 1 and 7),
  title text not null,
  kind text not null default 'liturgico'
    check (kind in ('liturgico', 'comunitario', 'accademico', 'formazione', 'altro')),
  start_time time not null,
  end_time time,
  place text,
  notes text,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists schedule_templates_weekday_idx on public.schedule_templates (weekday, start_time);

-- ---------------------------------------------------------------------------
-- 2. ECCEZIONI DATATE (valgono solo per una data)
--    - override: sostituisce un appuntamento della griglia in quella data
--    - extra:    aggiunge un appuntamento solo in quella data
--    - canceled: annulla un appuntamento della griglia in quella data
-- ---------------------------------------------------------------------------
create table if not exists public.schedule_overrides (
  id uuid primary key default gen_random_uuid(),
  day date not null,
  template_id uuid references public.schedule_templates (id) on delete cascade,
  action text not null default 'override' check (action in ('override', 'extra', 'canceled')),
  title text,
  kind text check (kind in ('liturgico', 'comunitario', 'accademico', 'formazione', 'altro')),
  start_time time,
  end_time time,
  place text,
  notes text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists schedule_overrides_day_idx on public.schedule_overrides (day);

-- ---------------------------------------------------------------------------
-- 3. RLS
-- ---------------------------------------------------------------------------
alter table public.schedule_templates enable row level security;
alter table public.schedule_overrides enable row level security;

-- Lettura: tutti gli utenti autenticati (l'orario è di tutta la comunità)
drop policy if exists schedule_templates_select on public.schedule_templates;
create policy schedule_templates_select on public.schedule_templates
  for select to authenticated using (true);

drop policy if exists schedule_overrides_select on public.schedule_overrides;
create policy schedule_overrides_select on public.schedule_overrides
  for select to authenticated using (true);

-- Scrittura della routine: solo il Rettore (l'orario fisso lo decide lui)
drop policy if exists schedule_templates_write on public.schedule_templates;
create policy schedule_templates_write on public.schedule_templates
  for all to authenticated
  using (public.current_role() = 'rettore')
  with check (public.current_role() = 'rettore');

-- Eccezioni: Rettore, Formatori e Padri Spirituali (come gli eventi comunitari)
drop policy if exists schedule_overrides_write on public.schedule_overrides;
create policy schedule_overrides_write on public.schedule_overrides
  for all to authenticated
  using (coalesce(public.current_role() in ('rettore', 'formatore', 'padre_spirituale'), false))
  with check (coalesce(public.current_role() in ('rettore', 'formatore', 'padre_spirituale'), false));

grant select on public.schedule_templates, public.schedule_overrides to authenticated;
grant insert, update, delete on public.schedule_templates, public.schedule_overrides to authenticated;

-- ---------------------------------------------------------------------------
-- 4. FUNZIONE: orario effettivo di un intervallo di giorni
--    Unisce griglia settimanale + eccezioni datate, già ordinate per ora.
-- ---------------------------------------------------------------------------
create or replace function public.orario_effettivo(p_from date, p_to date)
returns table (
  day date,
  title text,
  kind text,
  start_time time,
  end_time time,
  place text,
  notes text,
  source text,
  template_id uuid,
  override_id uuid
)
language sql
stable
security definer
set search_path = public
as $$
  with giorni as (
    select g::date as d
    from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') as g
  ),
  base as (
    select g.d as day,
           t.title, t.kind, t.start_time, t.end_time, t.place, t.notes,
           'griglia'::text as source,
           t.id as template_id,
           null::uuid as override_id
    from giorni g
    join public.schedule_templates t
      on t.weekday = (extract(isodow from g.d))::smallint
     and t.is_active
    where not exists (
      select 1 from public.schedule_overrides o
      where o.day = g.d and o.template_id = t.id and o.action = 'canceled'
    )
    and not exists (
      select 1 from public.schedule_overrides o
      where o.day = g.d and o.template_id = t.id and o.action = 'override'
    )
  ),
  modifiche as (
    select o.day,
           coalesce(o.title, t.title) as title,
           coalesce(o.kind, t.kind) as kind,
           coalesce(o.start_time, t.start_time) as start_time,
           coalesce(o.end_time, t.end_time) as end_time,
           coalesce(o.place, t.place) as place,
           coalesce(o.notes, t.notes) as notes,
           'modificato'::text as source,
           t.id as template_id,
           o.id as override_id
    from public.schedule_overrides o
    left join public.schedule_templates t on t.id = o.template_id
    where o.day between p_from and p_to
      and o.action = 'override'
      and o.template_id is not null
  ),
  aggiunte as (
    select o.day, o.title, o.kind, o.start_time, o.end_time, o.place, o.notes,
           'aggiunto'::text as source,
           null::uuid as template_id,
           o.id as override_id
    from public.schedule_overrides o
    where o.day between p_from and p_to
      and o.action = 'extra'
  )
  select * from base
  union all select * from modifiche
  union all select * from aggiunte
  order by day, start_time
$$;

revoke all on function public.orario_effettivo(date, date) from public;
grant execute on function public.orario_effettivo(date, date) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. FUNZIONE: imposta (o sostituisce) la griglia di un giorno
--    Comoda per l'interfaccia: si invia tutta la giornata in un colpo solo.
-- ---------------------------------------------------------------------------
create or replace function public.imposta_giorno_orario(p_weekday smallint, p_items jsonb)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_item jsonb;
  v_count int := 0;
  v_order int := 0;
begin
  if public.current_role() is distinct from 'rettore' then
    raise exception 'Solo il Rettore può modificare l''orario della settimana.';
  end if;
  if p_weekday not between 1 and 7 then
    raise exception 'Giorno della settimana non valido.';
  end if;

  delete from public.schedule_templates where weekday = p_weekday;

  if p_items is not null and jsonb_typeof(p_items) = 'array' then
    for v_item in select * from jsonb_array_elements(p_items) loop
      continue when coalesce(trim(v_item ->> 'title'), '') = '';
      continue when coalesce(v_item ->> 'start_time', '') = '';
      insert into public.schedule_templates
        (weekday, title, kind, start_time, end_time, place, notes, sort_order, created_by)
      values (
        p_weekday,
        trim(v_item ->> 'title'),
        coalesce(nullif(v_item ->> 'kind', ''), 'liturgico'),
        (v_item ->> 'start_time')::time,
        nullif(v_item ->> 'end_time', '')::time,
        nullif(trim(coalesce(v_item ->> 'place', '')), ''),
        nullif(trim(coalesce(v_item ->> 'notes', '')), ''),
        v_order,
        auth.uid()
      );
      v_order := v_order + 1;
      v_count := v_count + 1;
    end loop;
  end if;

  return v_count;
end;
$$;

revoke all on function public.imposta_giorno_orario(smallint, jsonb) from public;
grant execute on function public.imposta_giorno_orario(smallint, jsonb) to authenticated;

comment on table public.schedule_templates is
  'Routine fissa della settimana: un appuntamento per riga, ripetuto ogni settimana.';
comment on table public.schedule_overrides is
  'Eccezioni datate alla routine: modifica, aggiunta o annullamento per un solo giorno.';

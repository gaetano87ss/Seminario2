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
  'Ricorda ogni mattina, su WhatsApp, compleanni e anniversari delle tre diocesi.'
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
do $$
begin
  if exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'registra_utente'
      and pg_get_function_identity_arguments(p.oid) like '%jsonb'
      and (select count(*) from unnest(p.proargtypes) t) = 9
  ) then
    execute 'drop function public.registra_utente(text, text, text, text, text, text, public.user_role, text, jsonb)';
  end if;
end $$;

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

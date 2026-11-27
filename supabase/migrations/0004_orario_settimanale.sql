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

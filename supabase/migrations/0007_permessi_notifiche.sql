-- ============================================================================
-- SEMINARIO 2.0 - Migrazione 0007
-- Permessi di lettura degli abbonamenti push per l'invio delle notifiche
-- Seminario Interdiocesano Regina Apostolorum - Ideazione e sviluppo: Gaetano Capuano
-- ============================================================================
-- Senza questi permessi la rotta /api/notify non riesce a leggere la tabella
-- push_subscriptions e nessuna notifica parte.
-- Eseguire DOPO 0005 e 0006.
-- ============================================================================

-- Ruoli che servono al server per leggere gli abbonamenti e cancellare quelli scaduti
grant usage on schema public to service_role;
grant select, delete on public.push_subscriptions to service_role;
grant select, insert, update, delete on public.push_subscriptions to postgres;

-- Il trigger di notifica deve poter leggere i profili per il nome dell'autore
grant select on public.profiles to service_role;
grant usage on schema extensions to service_role;

-- Registro delle notifiche (per controllare che partano)
grant select, insert on public.notification_log to service_role;

-- Verifica finale
do $verifica$
begin
  if exists (select 1 from pg_tables where schemaname = 'public' and tablename = 'push_subscriptions') then
    raise notice 'push_subscriptions: tabella presente';
  else
    raise notice 'ATTENZIONE: push_subscriptions non esiste - eseguire prima la migrazione 0005';
  end if;

  if exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'notify_avviso'
  ) then
    raise notice 'notify_avviso: trigger presente';
  else
    raise notice 'ATTENZIONE: notify_avviso non esiste - eseguire prima la migrazione 0006';
  end if;
end
$verifica$;

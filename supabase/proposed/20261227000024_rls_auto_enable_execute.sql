-- =====================================================================
-- APPLIED to the live database on 29 December 2026. Review: docs/DATABASE_MIGRATION_REVIEW.md
--
-- public.rls_auto_enable() turns on row level security for every new table. Supabase runs it by
-- itself through the event trigger "ensure_rls". Nobody needs to call it, so visitors and
-- signed-in users lose the right to do so.
--
--   * The function and the event trigger are not changed; new tables are still protected.
--   * The database owner and the service role keep their right.
--
-- Rollback: supabase/proposed/rollback/20261227000024_rls_auto_enable_execute.sql
-- =====================================================================
begin;
set local lock_timeout = '5s';
do $$ begin
  -- a database built only from the migrations in this repository does not have the function
  if to_regprocedure('public.rls_auto_enable()') is null then raise notice 'rls_auto_enable() is not in this database: nothing to do'; return; end if;
  revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  grant execute on function public.rls_auto_enable() to service_role;
end $$;
commit;

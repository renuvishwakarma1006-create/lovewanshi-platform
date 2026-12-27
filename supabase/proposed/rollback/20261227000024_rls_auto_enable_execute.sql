-- =====================================================================
-- ROLLBACK of 20261227000024_rls_auto_enable_execute.sql. Run only if that migration was applied and must be undone.
--   * Gives the earlier execution right back. The function itself was never changed.
-- =====================================================================
begin;
set local lock_timeout = '5s';
do $$ begin
  if to_regprocedure('public.rls_auto_enable()') is null then return; end if;
  grant execute on function public.rls_auto_enable() to public, anon, authenticated;
end $$;

commit;

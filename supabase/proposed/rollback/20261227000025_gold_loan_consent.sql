-- =====================================================================
-- ROLLBACK of 20261227000025_gold_loan_consent.sql. Run only if that migration was applied and must be undone.
--   * Undo 20261227000026 first if it was applied.
--   * The website goes back to the older function by itself.
--   * The consent columns stay, so no consent record is lost. Removing them would delete evidence
--     and is therefore not part of this script.
-- =====================================================================
begin;
set local lock_timeout = '5s';
do $$ begin
  if to_regprocedure('public.submit_gold_lead(text,text,numeric,integer,uuid,text)') is null then raise exception 'Undo 20261227000026_gold_loan_consent_required.sql first'; end if;
end $$;
drop function public.submit_gold_lead(text, text, numeric, integer, uuid, text, boolean, text, text);

commit;

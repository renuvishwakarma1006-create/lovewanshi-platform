-- =====================================================================
-- APPLIED to the live database on 29 December 2026. Review: docs/DATABASE_MIGRATION_REVIEW.md
-- Step 2 of 2. Apply only when the website that sends the consent is live.
--
-- Removes the older version of the gold-loan function, which does not know about consent.
-- From then on the database refuses every gold-loan enquiry without consent.
-- No table, row or policy is changed.
--
-- Rollback: supabase/proposed/rollback/20261227000026_gold_loan_consent_required.sql
-- =====================================================================
begin;
set local lock_timeout = '5s';
do $$ begin
  if to_regprocedure('public.submit_gold_lead(text,text,numeric,integer,uuid,text,boolean,text,text)') is null then raise exception 'Apply 20261227000025_gold_loan_consent.sql first'; end if;
end $$;
drop function public.submit_gold_lead(text, text, numeric, integer, uuid, text);
commit;

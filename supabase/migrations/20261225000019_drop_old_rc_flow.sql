-- Remove the retired two-sided RC drawdown/settlement flow. It was replaced by rc_ledger (migration 0015).
-- Checked before removal: both tables empty, no audit rows for them, no foreign keys from other tables,
-- no views; only the retired functions below used them, and the website no longer calls those.
do $$ begin
  if exists (select 1 from public.rc_transactions) or exists (select 1 from public.rc_settlement_requests) then
    raise exception 'old RC tables are not empty — not removing them';
  end if;
end $$;

drop function if exists public.rc_summary();
drop function if exists public.rc_save_account(uuid, uuid, text, text, numeric, date, date, text, text);
drop function if exists public.rc_request_drawdown(uuid, numeric, text, date, uuid, text);
drop function if exists public.rc_decide_drawdown(uuid, boolean, text);
drop function if exists public.rc_request_settlement(uuid, numeric, text);
drop function if exists public.rc_decide_settlement(uuid, boolean, text);
drop function if exists private.rc_utilized(uuid);
drop function if exists private.rc_outstanding(uuid);

drop table if exists public.rc_settlement_requests;
drop table if exists public.rc_transactions;

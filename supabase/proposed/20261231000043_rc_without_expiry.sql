-- File 43. An RC limit has no expiry date: it goes on until it is changed or the RC is closed.
-- The screens no longer ask for one. This removes the date from the RCs that still have one; otherwise the
-- database would send "expiring" messages and refuse new entries after that day.
-- Nothing else changes: no table, no function, no permission, no limit, no amount and no entry of the history.
-- The old date is kept in the activity log and in the audit record, so it can be put back (see the rollback file).
begin;
set local lock_timeout = '5s';
do $$
declare
  v_sum text := (select concat_ws('/', count(*), sum(sanctioned_limit)) from public.rc_accounts);
  v_led text := (select md5(coalesce(string_agg(l::text, '' order by seq), '')) from public.rc_ledger l);
begin
  alter table public.rc_accounts disable trigger rc_accounts_not_deleted; -- a deleted RC can be brought back later, then also without a date
  insert into public.activity_logs (actor, actor_role, action, target)
    select 'System', 'system', 'removed the expiry date of the RC', a.account_name || ' · ' || to_char(a.valid_to, 'DD Mon YYYY') from public.rc_accounts a where a.valid_to is not null;
  update public.rc_accounts set valid_to = null, expiry_alert_stage = null where valid_to is not null;
  alter table public.rc_accounts enable trigger rc_accounts_not_deleted;
  if v_sum is distinct from (select concat_ws('/', count(*), sum(sanctioned_limit)) from public.rc_accounts)
    or v_led is distinct from (select md5(coalesce(string_agg(l::text, '' order by seq), '')) from public.rc_ledger l) then
    raise exception 'File 43 stopped: a limit or an entry would have changed. Nothing was changed.';
  end if;
end $$;
commit;

-- ROLLBACK of 20261231000043_rc_without_expiry.sql: the expiry dates come back from the activity log.
-- An RC that has got a new name since then is skipped; its old date is in the activity log.
begin;
set local lock_timeout = '5s';
alter table public.rc_accounts disable trigger rc_accounts_not_deleted;
update public.rc_accounts a set valid_to = to_date(right(l.target, 11), 'DD Mon YYYY')
  from (select distinct on (target) target from public.activity_logs where action = 'removed the expiry date of the RC' and actor = 'System' order by target, created_at desc) l
  where a.valid_to is null and l.target = a.account_name || ' · ' || right(l.target, 11);
alter table public.rc_accounts enable trigger rc_accounts_not_deleted;
commit;

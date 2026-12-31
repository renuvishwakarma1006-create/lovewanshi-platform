-- ROLLBACK of 20261231000045_add_bank_partner.sql. Companies added since then stay; Bajaj Finance is removed only while nothing uses it.
begin;
set local lock_timeout = '5s';
drop function public.add_bank_partner(text, text, text, boolean);
drop function public.set_bank_partner_logo(uuid, text);
drop function private.partner_logo_ok(text);
do $$ begin
  delete from public.finance_partners where slug = 'bajaj-finance';
exception when foreign_key_violation then raise notice 'Bajaj Finance is in use and stays.';
end $$;
commit;

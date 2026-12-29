-- =====================================================================
-- ROLLBACK of 20261229000032_customer_logins.sql. Run only if that migration was applied and must be undone.
--   * It stops, without any change, while a joined pair exists, because the copy needed to separate it
--     again would be lost. Take those back on the page first.
--   * "Not the same person" decisions are forgotten.
-- =====================================================================
begin;
set local lock_timeout = '5s';
do $$ begin
  if exists (select 1 from private.customer_login_decisions where decision = 'joined' and undone_at is null) then
    raise exception 'Some customer logins are joined. Take them back on the page "Customer logins" first.';
  end if;
end $$;
drop function public.customer_login_list();
drop function public.join_customer_login(uuid, uuid, text);
drop function public.mark_customer_login_different(uuid, uuid);
drop function public.undo_customer_login(uuid);
drop function private.merge_customers(uuid, uuid);
drop function private.move_customer_rows(uuid, uuid);
drop function private.customer_card(public.customers);
drop table private.customer_login_decisions;
notify pgrst, 'reload schema';
commit;

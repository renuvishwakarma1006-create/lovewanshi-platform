-- =====================================================================
-- ROLLBACK of 20261228000029_sales_list.sql. Run only if that migration was applied and must be undone.
--   * It stops, without any change, while the list contains sales, so no sales record can be lost.
--   * The monthly totals stay as they are.
-- =====================================================================
begin;
set local lock_timeout = '5s';
do $$ begin
  if exists (select 1 from public.sales) then raise exception 'The sales list is not empty. Download and remove its rows on purpose first.'; end if;
end $$;
drop function public.save_sale(uuid, jsonb, boolean);
drop function public.cancel_sale(uuid, text, boolean);
drop function private.sale_month_add(date, bigint, integer);
drop table public.sales;
commit;

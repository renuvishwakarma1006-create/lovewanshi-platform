-- RUN on production on 30 December 2026, after 20261230000036_rc_facilities.sql, with the owner's approval.
-- 1. Both managers may use everything of every RC account: the second manager had only "record" for one finance partner.
-- 2. The RC account that exists today gets its product category from the list ("tractors" -> Tractors). Amounts are not touched.
begin;
do $$ declare n int; begin
  update public.rc_access set can_view = true, can_record = true, can_verify = true, can_manage_limits = true where manager_id is not null and not (can_record and can_verify and can_manage_limits);
  get diagnostics n = row_count; if n > 1 then raise exception 'expected at most one manager with fewer rights, found %', n; end if;
  update public.rc_accounts a set category_ids = array[c.id], product_category = c.name from public.rc_categories c where cardinality(a.category_ids) = 0 and lower(trim(a.product_category)) = lower(c.name);
  get diagnostics n = row_count; if n > 1 then raise exception 'expected at most one account without a category from the list, found %', n; end if;
end $$;
commit;

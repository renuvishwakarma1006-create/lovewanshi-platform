-- =====================================================================
-- APPLIED to the live database on 29 December 2026. Guide: docs/OFFICE_FEATURES.md, section 6
--
-- The whole team records what was sold, with the buyer's details.
--
--   * sales gets three new boxes: what kind of thing was sold (vehicle, spare part, other), where it was sold
--     (showroom, website, other) and the enquiry it came from. customers gets one: "Other details".
--   * save_sale(): until now only the owner. Now an employee records an own sale, and a manager records and
--     corrects sales of the own team. The owner is told about each one. Cancelling stays with the owner.
--   * One new reading rule on sales: an employee sees the own sales, a manager those of the own team.
--     The owner's rule stays as it is.
--   * A spare part or other item adds to the month's sales value, but not to the number of vehicles sold.
--   * The same vehicle cannot be entered as sold twice.
--   * Existing rows: none is changed. No table is added. The website that is live now keeps working.
--
-- Needs 20261228000029_sales_list.sql. Independent of the other proposed files.
-- Rollback: supabase/proposed/rollback/20261229000031_sales_by_staff.sql
-- =====================================================================
begin;
set local lock_timeout = '5s';

alter table public.customers
  add column other_details text constraint customers_other_details_len check (char_length(other_details) <= 500);
alter table public.sales
  add column item_kind text not null default 'vehicle' constraint sales_item_kind_known check (item_kind in ('vehicle', 'part', 'other')),
  add column sold_via text constraint sales_sold_via_known check (sold_via in ('showroom', 'website', 'other')),
  add column enquiry_id uuid references public.enquiries (id) on delete set null;
create index sales_enquiry_idx on public.sales (enquiry_id);

create policy "sales: staff read the own team" on public.sales for select to authenticated using ((select private.can_see_employee(employee_id)));

/** Records a new sale, or corrects one (same p_id). Returns its number, e.g. SAL-5101. */
create or replace function public.save_sale(p_id uuid, p jsonb, p_new boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare
  old public.sales; r public.sales;
  v_role text := coalesce(private.my_profile_role()::text, '');
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_units integer; v_state text; v_ref text;
begin
  if v_role not in ('owner', 'manager', 'employee') then raise exception 'Only the team can record sales' using errcode = '42501'; end if;
  if p_id is null or p is null or p_new is null then raise exception 'Please reload the page and try again' using errcode = '22023'; end if;
  if v_role = 'employee' and not p_new then raise exception 'Ask your manager or the owner to correct a sale' using errcode = '42501'; end if;
  select * into old from public.sales where id = p_id for update;
  if p_new and found then                                  -- the same save arrived twice
    if v_role <> 'owner' and old.created_by is distinct from (select auth.uid()) then raise exception 'Please reload the page and try again' using errcode = '22023'; end if;
    return old.ref;
  end if;
  if not p_new and (not found or (v_role <> 'owner' and not private.can_see_employee(old.employee_id))) then raise exception 'This sale was not found' using errcode = '22023'; end if;
  if old.status = 'cancelled' then raise exception 'A cancelled sale cannot be changed' using errcode = '22023'; end if;

  r.sale_date := (p ->> 'sale_date')::date;
  r.price := (p ->> 'price')::bigint;
  r.received := coalesce((p ->> 'received')::bigint, 0);
  r.payment_type := nullif(p ->> 'payment_type', '');
  r.customer_id := nullif(p ->> 'customer_id', '')::uuid;
  r.employee_id := case when v_role = 'employee' then private.my_employee_id() else nullif(p ->> 'employee_id', '')::uuid end;
  r.notes := nullif(trim(p ->> 'notes'), '');
  r.title := trim(coalesce(p ->> 'title', ''));
  r.vehicle_id := case when p_new then nullif(p ->> 'vehicle_id', '')::uuid else old.vehicle_id end;
  r.item_kind := case when r.vehicle_id is not null then 'vehicle' else coalesce(nullif(p ->> 'item_kind', ''), old.item_kind, 'vehicle') end;
  r.sold_via := case when p ? 'sold_via' then nullif(p ->> 'sold_via', '') else old.sold_via end;
  if r.sale_date is null or r.sale_date > v_today or r.sale_date < date '2000-01-01' then raise exception 'Choose today or an earlier date' using errcode = '22023'; end if;
  if r.price is null or r.price not between 1 and 9999999999 then raise exception 'Enter the sale price' using errcode = '22023'; end if;
  if r.received not between 0 and r.price then raise exception 'The amount received cannot be more than the sale price' using errcode = '22023'; end if;
  if char_length(r.title) not between 2 and 160 then raise exception 'Write what was sold' using errcode = '22023'; end if;
  if r.payment_type is not null and r.payment_type not in ('cash', 'upi', 'bank', 'cheque', 'finance', 'mixed') then raise exception 'Choose a payment type from the list' using errcode = '22023'; end if;
  if r.item_kind not in ('vehicle', 'part', 'other') then raise exception 'Choose what kind of thing was sold' using errcode = '22023'; end if;
  if r.sold_via is not null and r.sold_via not in ('showroom', 'website', 'other') then raise exception 'Choose where it was sold' using errcode = '22023'; end if;
  if v_role <> 'owner' then
    if r.employee_id is null or not private.can_see_employee(r.employee_id) then raise exception 'Choose the employee of your team who sold it' using errcode = '22023'; end if;
    -- a buyer already on the sale may have moved to another team since; that does not block a correction
    if r.customer_id is not null and r.customer_id is distinct from old.customer_id and not private.can_see_customer(r.customer_id) then
      raise exception 'This customer is not in your team' using errcode = '42501';
    end if;
  end if;
  -- the buyer's name is kept with the sale, so the list stays complete if the customer record is removed later
  r.buyer_name := nullif(left(trim(coalesce((select c.name from public.customers c where c.id = r.customer_id), p ->> 'buyer_name')), 120), '');
  v_units := case when r.item_kind = 'vehicle' then 1 else 0 end;

  if p_new then
    r.in_totals := coalesce((p ->> 'in_totals')::boolean, true);
    if r.vehicle_id is not null then
      select status::text into v_state from public.vehicles where id = r.vehicle_id for update; -- two people selling the same vehicle wait for each other here
      select ref into v_ref from public.sales where vehicle_id = r.vehicle_id and status = 'recorded' and id <> p_id limit 1;
      if v_ref is not null then raise exception 'This vehicle is already in the sales list as %', v_ref using errcode = '22023'; end if;
      if v_state = 'sold' and v_role <> 'owner' then raise exception 'This vehicle is already marked as sold. Please ask the owner.' using errcode = '22023'; end if;
    end if;
    r.enquiry_id := (select e.id from public.enquiries e where e.id = nullif(p ->> 'enquiry_id', '')::uuid and e.customer_id = r.customer_id);
    insert into public.sales (id, sale_date, vehicle_id, title, customer_id, buyer_name, price, received, payment_type, employee_id, notes, in_totals, created_by, item_kind, sold_via, enquiry_id)
    values (p_id, r.sale_date, r.vehicle_id, r.title, r.customer_id, r.buyer_name, r.price, r.received, r.payment_type, r.employee_id, r.notes, r.in_totals, (select auth.uid()), r.item_kind, r.sold_via, r.enquiry_id)
    on conflict (id) do nothing returning ref into r.ref;
    if r.ref is null then return (select s.ref from public.sales s where s.id = p_id); end if;
    if r.in_totals then perform private.sale_month_add(r.sale_date, r.price, v_units); end if;
    if r.vehicle_id is not null then update public.vehicles set status = 'sold' where id = r.vehicle_id; end if;
    perform private.log('recorded the sale of', r.title || ' (' || r.ref || ', ₹' || r.price || ')');
    if v_role <> 'owner' then
      perform private.notify('owner', null, 'New sale recorded', r.ref || ' · ' || r.title || ' · ₹' || r.price || ' · by ' || private.actor_name()
        || case when r.in_totals then '' else ' · not added to the monthly figures' end, 'activity', '/app/owner/sales');
    end if;
    return r.ref;
  end if;

  if old.in_totals and (old.price, date_trunc('month', old.sale_date), old.item_kind) is distinct from (r.price, date_trunc('month', r.sale_date), r.item_kind) then
    perform private.sale_month_add(old.sale_date, -old.price, case when old.item_kind = 'vehicle' then -1 else 0 end);
    perform private.sale_month_add(r.sale_date, r.price, v_units);
  end if;
  update public.sales set sale_date = r.sale_date, title = r.title, customer_id = r.customer_id, buyer_name = r.buyer_name, price = r.price, received = r.received,
    payment_type = r.payment_type, employee_id = r.employee_id, notes = r.notes, item_kind = r.item_kind, sold_via = r.sold_via, updated_at = now() where id = p_id;
  perform private.log('corrected the sale', old.ref || ' ' || r.title
    || case when old.price <> r.price then ' (price ₹' || old.price || ' → ₹' || r.price || ')' else '' end
    || case when old.received <> r.received then ' (received ₹' || old.received || ' → ₹' || r.received || ')' else '' end);
  if v_role <> 'owner' then
    perform private.notify('owner', null, 'Sale corrected', old.ref || ' · ' || r.title || ' · by ' || private.actor_name(), 'activity', '/app/owner/sales');
  end if;
  return old.ref;
end $$;

/** Cancels a sale: it stays in the list, leaves the month's total, and the vehicle can be offered again. Owner only, as before. */
create or replace function public.cancel_sale(p_id uuid, p_reason text, p_available boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare s public.sales;
begin
  if not private.is_owner() then raise exception 'Only the owner can cancel sales' using errcode = '42501'; end if;
  select * into s from public.sales where id = p_id for update;
  if not found then raise exception 'This sale was not found' using errcode = '22023'; end if;
  if s.status = 'cancelled' then return s.ref; end if;
  if char_length(trim(coalesce(p_reason, ''))) not between 3 and 300 then raise exception 'Write why the sale is cancelled' using errcode = '22023'; end if;
  update public.sales set status = 'cancelled', cancel_reason = trim(p_reason), updated_at = now() where id = p_id;
  if s.in_totals then perform private.sale_month_add(s.sale_date, -s.price, case when s.item_kind = 'vehicle' then -1 else 0 end); end if;
  if coalesce(p_available, false) and s.vehicle_id is not null then update public.vehicles set status = 'available' where id = s.vehicle_id and status = 'sold'; end if;
  perform private.log('cancelled the sale', s.ref || ' ' || s.title || ': ' || trim(p_reason));
  return s.ref;
end $$;

notify pgrst, 'reload schema';
commit;

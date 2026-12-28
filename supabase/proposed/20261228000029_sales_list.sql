-- =====================================================================
-- APPLIED to the live database on 28 December 2026. Guide: docs/OWNER_TWO_STEP_AND_SALES.md
--
-- A list of single sales, for the owner. Until now only the total of each month was kept.
--
--   * New table public.sales. Only the owner can read it. Nobody writes to it directly:
--     public.save_sale() and public.cancel_sale() check every value and are owner-only.
--   * Saving a sale adds it to the month's total and marks the vehicle as sold, all in one step.
--     Correcting or cancelling it corrects the month's total too.
--   * A sale is never deleted. A mistake is cancelled and stays in the list as cancelled.
--   * Existing rows: none is changed by this file.
--
-- Independent of the other proposed files.
-- Rollback: supabase/proposed/rollback/20261228000029_sales_list.sql
-- =====================================================================
begin;
set local lock_timeout = '5s';

create sequence public.sale_ref_seq start 5101;
create table public.sales (
  id uuid primary key,                       -- made by the website, so pressing Save twice cannot record a sale twice
  ref text not null unique default ('SAL-' || nextval('public.sale_ref_seq')),
  sale_date date not null check (sale_date >= date '2000-01-01'),
  vehicle_id uuid references public.vehicles (id) on delete set null,
  title text not null check (char_length(title) between 2 and 160),
  customer_id uuid references public.customers (id) on delete set null,
  buyer_name text check (char_length(buyer_name) <= 120),
  price bigint not null check (price between 1 and 9999999999),
  received bigint not null default 0,
  payment_type text check (payment_type in ('cash', 'upi', 'bank', 'cheque', 'finance', 'mixed')),
  employee_id uuid references public.employees (id) on delete set null,
  notes text check (char_length(notes) <= 1000),
  in_totals boolean not null default true,   -- false: this sale was already part of the month's figures
  status text not null default 'recorded' check (status in ('recorded', 'cancelled')),
  cancel_reason text check (char_length(cancel_reason) <= 300),
  created_at timestamptz not null default now(),
  created_by uuid,
  updated_at timestamptz not null default now(),
  constraint sales_received_within_price check (received between 0 and price)
);
alter sequence public.sale_ref_seq owned by public.sales.ref;
create index sales_date_idx on public.sales (sale_date desc, created_at desc);
create index sales_vehicle_idx on public.sales (vehicle_id);
create index sales_customer_idx on public.sales (customer_id);
create index sales_employee_idx on public.sales (employee_id);

alter table public.sales enable row level security;
revoke all on public.sales from public, anon, authenticated;
revoke all on sequence public.sale_ref_seq from public, anon, authenticated;
grant select on public.sales to authenticated;
create policy "sales: owner reads" on public.sales for select to authenticated using ((select private.is_owner()));

/** Adds to (or takes from) one month's total. A total never goes below zero. */
create function private.sale_month_add(p_date date, p_amount bigint, p_units integer) returns void
language sql security definer set search_path = '' as $$
  insert into public.business_monthly as b (month, revenue, units_sold)
  values (date_trunc('month', p_date)::date, greatest(p_amount, 0), greatest(p_units, 0))
  on conflict (month) do update set revenue = greatest(b.revenue + p_amount, 0), units_sold = greatest(b.units_sold + p_units, 0)
$$;
revoke all on function private.sale_month_add(date, bigint, integer) from public, anon, authenticated;

/** Records a new sale, or corrects one (same p_id). Returns its number, e.g. SAL-5101. */
create function public.save_sale(p_id uuid, p jsonb, p_new boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare
  old public.sales; r public.sales;
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if not private.is_owner() then raise exception 'Only the owner can record sales' using errcode = '42501'; end if;
  if p_id is null or p is null or p_new is null then raise exception 'Please reload the page and try again' using errcode = '22023'; end if;
  select * into old from public.sales where id = p_id for update;
  if p_new and found then return old.ref; end if;         -- the same save arrived twice
  if not p_new and not found then raise exception 'This sale was not found' using errcode = '22023'; end if;
  if old.status = 'cancelled' then raise exception 'A cancelled sale cannot be changed' using errcode = '22023'; end if;

  r.sale_date := (p ->> 'sale_date')::date;
  r.price := (p ->> 'price')::bigint;
  r.received := coalesce((p ->> 'received')::bigint, 0);
  r.payment_type := nullif(p ->> 'payment_type', '');
  r.customer_id := nullif(p ->> 'customer_id', '')::uuid;
  r.employee_id := nullif(p ->> 'employee_id', '')::uuid;
  r.notes := nullif(trim(p ->> 'notes'), '');
  r.title := trim(coalesce(p ->> 'title', ''));
  if r.sale_date is null or r.sale_date > v_today or r.sale_date < date '2000-01-01' then raise exception 'Choose today or an earlier date' using errcode = '22023'; end if;
  if r.price is null or r.price not between 1 and 9999999999 then raise exception 'Enter the sale price' using errcode = '22023'; end if;
  if r.received not between 0 and r.price then raise exception 'The amount received cannot be more than the sale price' using errcode = '22023'; end if;
  if char_length(r.title) not between 2 and 160 then raise exception 'Write what was sold' using errcode = '22023'; end if;
  if r.payment_type is not null and r.payment_type not in ('cash', 'upi', 'bank', 'cheque', 'finance', 'mixed') then raise exception 'Choose a payment type from the list' using errcode = '22023'; end if;
  -- the buyer's name is kept with the sale, so the list stays complete if the customer record is removed later
  r.buyer_name := nullif(left(trim(coalesce((select c.name from public.customers c where c.id = r.customer_id), p ->> 'buyer_name')), 120), '');

  if p_new then
    r.vehicle_id := nullif(p ->> 'vehicle_id', '')::uuid;
    r.in_totals := coalesce((p ->> 'in_totals')::boolean, true);
    insert into public.sales (id, sale_date, vehicle_id, title, customer_id, buyer_name, price, received, payment_type, employee_id, notes, in_totals, created_by)
    values (p_id, r.sale_date, r.vehicle_id, r.title, r.customer_id, r.buyer_name, r.price, r.received, r.payment_type, r.employee_id, r.notes, r.in_totals, (select auth.uid()))
    on conflict (id) do nothing returning ref into r.ref;
    if r.ref is null then return (select s.ref from public.sales s where s.id = p_id); end if;
    if r.in_totals then perform private.sale_month_add(r.sale_date, r.price, 1); end if;
    if r.vehicle_id is not null then update public.vehicles set status = 'sold' where id = r.vehicle_id; end if;
    insert into public.activity_logs (actor, actor_role, action, target) values (private.actor_name(), 'owner', 'recorded the sale of', r.title || ' (' || r.ref || ', ₹' || r.price || ')');
    return r.ref;
  end if;

  if old.in_totals and (old.price, date_trunc('month', old.sale_date)) is distinct from (r.price, date_trunc('month', r.sale_date)) then
    perform private.sale_month_add(old.sale_date, -old.price, -1);
    perform private.sale_month_add(r.sale_date, r.price, 1);
  end if;
  update public.sales set sale_date = r.sale_date, title = r.title, customer_id = r.customer_id, buyer_name = r.buyer_name, price = r.price, received = r.received,
    payment_type = r.payment_type, employee_id = r.employee_id, notes = r.notes, updated_at = now() where id = p_id;
  insert into public.activity_logs (actor, actor_role, action, target) values (private.actor_name(), 'owner', 'corrected the sale', old.ref || ' ' || r.title
    || case when old.price <> r.price then ' (price ₹' || old.price || ' → ₹' || r.price || ')' else '' end
    || case when old.received <> r.received then ' (received ₹' || old.received || ' → ₹' || r.received || ')' else '' end);
  return old.ref;
end $$;

/** Cancels a sale: it stays in the list, leaves the month's total, and the vehicle can be offered again. */
create function public.cancel_sale(p_id uuid, p_reason text, p_available boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare s public.sales;
begin
  if not private.is_owner() then raise exception 'Only the owner can cancel sales' using errcode = '42501'; end if;
  select * into s from public.sales where id = p_id for update;
  if not found then raise exception 'This sale was not found' using errcode = '22023'; end if;
  if s.status = 'cancelled' then return s.ref; end if;
  if char_length(trim(coalesce(p_reason, ''))) not between 3 and 300 then raise exception 'Write why the sale is cancelled' using errcode = '22023'; end if;
  update public.sales set status = 'cancelled', cancel_reason = trim(p_reason), updated_at = now() where id = p_id;
  if s.in_totals then perform private.sale_month_add(s.sale_date, -s.price, -1); end if;
  if coalesce(p_available, false) and s.vehicle_id is not null then update public.vehicles set status = 'available' where id = s.vehicle_id and status = 'sold'; end if;
  insert into public.activity_logs (actor, actor_role, action, target) values (private.actor_name(), 'owner', 'cancelled the sale', s.ref || ' ' || s.title || ': ' || trim(p_reason));
  return s.ref;
end $$;
revoke all on function public.save_sale(uuid, jsonb, boolean), public.cancel_sale(uuid, text, boolean) from public, anon;
grant execute on function public.save_sale(uuid, jsonb, boolean), public.cancel_sale(uuid, text, boolean) to authenticated;
commit;

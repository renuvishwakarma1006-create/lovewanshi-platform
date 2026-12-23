-- =====================================================================
-- Service centre & spare parts
--
--  Catalogue (owner-managed, public reads only what is published):
--    service_categories, vehicle_brands, vehicle_models,
--    service_catalog (+ service_catalog_models), service_packages,
--    spare_part_categories, spare_parts, spare_part_compatibility
--  Work (staff-managed, customers see only their own):
--    service_bookings (replaces the old service_requests table),
--    service_booking_events, service_booking_items,
--    service_inspection_reports, service_quotations,
--    spare_part_enquiries, service_feedback
--
--  Prices, packages, parts, brands and models are NOT invented here:
--  only the vehicle categories, service types and part categories the
--  business listed are seeded. Prices stay empty ("final price after
--  inspection") and packages stay unpublished until the owner fills them.
-- =====================================================================

-- ---------------------------------------------------------------- helpers
create or replace function private.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;

/** Hard-to-guess public reference, e.g. SB-7K3M9Q (no 0/O/1/I). */
create or replace function private.random_ref(p_prefix text)
returns text language plpgsql volatile set search_path = '' as $$
declare
  alphabet constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  v text := '';
  b bytea := extensions.gen_random_bytes(6);
begin
  for i in 0..5 loop v := v || substr(alphabet, (get_byte(b, i) % 32) + 1, 1); end loop;
  return p_prefix || '-' || v;
end $$;

-- a signed-in customer with no customer record gets linked to the new record
-- (the profile guard would otherwise refuse this system change)
create or replace function private.ensure_customer(p_name text, p_phone text, p_location text, p_interest text)
returns public.customers language plpgsql security definer set search_path = '' as $$
declare
  v_phone text := private.normalize_phone(p_phone);
  v_row public.customers;
  v_emp uuid;
begin
  if private.my_customer_id() is not null then
    select * into v_row from public.customers where id = private.my_customer_id();
    return v_row;
  end if;
  if v_phone !~ '^[6-9][0-9]{9}$' then
    raise exception 'Enter a valid 10-digit mobile number' using errcode = '22023';
  end if;
  if char_length(trim(coalesce(p_name, ''))) < 2 then
    raise exception 'Name is required' using errcode = '22023';
  end if;
  select * into v_row from public.customers where phone = v_phone;
  if found then return v_row; end if;

  select e.id into v_emp from public.employees e
  where e.status = 'active'
  order by (e.location = p_location) desc, (select count(*) from public.customers c where c.employee_id = e.id), e.joined_at
  limit 1;

  insert into public.customers (name, phone, location, source, status, employee_id, interest)
  values (trim(p_name), v_phone, coalesce(nullif(p_location, ''), 'Bawdikheda'), 'website', 'lead', v_emp, coalesce(p_interest, 'tractor'))
  returning * into v_row;

  perform set_config('lw.system', 'on', true);
  update public.profiles set customer_id = v_row.id
  where id = (select auth.uid()) and role = 'customer' and customer_id is null;
  perform set_config('lw.system', 'off', true);
  return v_row;
end $$;

-- GST settings for service charges (spare-part prices are MRP-inclusive)
alter table public.settings
  add column if not exists gst_registered boolean not null default false,
  add column if not exists gstin text,
  add column if not exists service_gst_rate numeric(5,2) not null default 18 check (service_gst_rate between 0 and 28),
  add column if not exists service_hours text;

-- ---------------------------------------------------------------- catalogue
create table public.service_categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,40}$'),
  vehicle_category public.vehicle_category unique,
  name text not null check (char_length(name) between 2 and 80),
  tagline text,
  description text,
  image_url text,
  sort int not null default 0,
  published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.vehicle_brands (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  logo_url text,
  sort int not null default 0,
  published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index vehicle_brands_name_key on public.vehicle_brands (lower(name));

create table public.vehicle_models (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.vehicle_brands (id) on delete cascade,
  category_id uuid not null references public.service_categories (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  year_from smallint check (year_from between 1950 and 2100),
  year_to smallint check (year_to between 1950 and 2100),
  published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (year_to is null or year_from is null or year_to >= year_from)
);
create unique index vehicle_models_unique on public.vehicle_models (brand_id, category_id, lower(name));
create index vehicle_models_category_idx on public.vehicle_models (category_id);

create table public.service_catalog (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references public.service_categories (id) on delete cascade, -- null = every category
  name text not null check (char_length(name) between 2 and 100),
  service_group text not null default 'other' check (service_group in
    ('preventive', 'engine', 'electrical', 'brake-clutch', 'transmission', 'battery', 'tyre-wheel', 'hydraulics', 'body', 'inspection', 'other')),
  description text,
  labour_charge numeric(10,2) check (labour_charge >= 0),
  inspection_charge numeric(10,2) check (inspection_charge >= 0),
  parts_estimate numeric(10,2) check (parts_estimate >= 0),
  requires_inspection boolean not null default true,
  duration_hours numeric(5,1) check (duration_hours > 0),
  featured boolean not null default false,
  sort int not null default 0,
  published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index service_catalog_category_idx on public.service_catalog (category_id, sort);

-- a service with no rows here applies to every model in its category
create table public.service_catalog_models (
  service_id uuid not null references public.service_catalog (id) on delete cascade,
  model_id uuid not null references public.vehicle_models (id) on delete cascade,
  primary key (service_id, model_id)
);
create index service_catalog_models_model_idx on public.service_catalog_models (model_id);

create table public.service_packages (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 100),
  category_id uuid references public.service_categories (id) on delete set null, -- null = any vehicle
  description text,
  inclusions text[] not null default '{}',
  price numeric(10,2) check (price >= 0),
  duration_hours numeric(5,1) check (duration_hours > 0),
  offer_text text,
  offer_price numeric(10,2) check (offer_price >= 0),
  offer_valid_until date,
  sort int not null default 0,
  published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (offer_price is null or price is null or offer_price <= price)
);

create table public.spare_part_categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,40}$'),
  name text not null,
  sort int not null default 0,
  published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.spare_parts (
  id uuid primary key default gen_random_uuid(),
  sku text not null check (char_length(sku) between 1 and 60),
  name text not null check (char_length(name) between 2 and 150),
  category_id uuid not null references public.spare_part_categories (id) on delete restrict,
  brand text,
  description text,
  images text[] not null default '{}',
  mrp numeric(10,2) check (mrp >= 0),
  selling_price numeric(10,2) check (selling_price >= 0),
  discount_pct numeric(5,1) generated always as (
    case when mrp > 0 and selling_price is not null and selling_price < mrp then round((mrp - selling_price) / mrp * 100, 1) else 0 end) stored,
  stock_qty integer not null default 0 check (stock_qty >= 0),
  low_stock_at integer not null default 2 check (low_stock_at >= 0),
  stock_status text generated always as (
    case when stock_qty <= 0 then 'out-of-stock' when stock_qty <= low_stock_at then 'low-stock' else 'in-stock' end) stored,
  warranty text,
  classification text check (classification in ('genuine', 'aftermarket')),
  unit text not null default 'piece',
  featured boolean not null default false,
  published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (selling_price is null or mrp is null or selling_price <= mrp)
);
create unique index spare_parts_sku_key on public.spare_parts (upper(sku));
create index spare_parts_category_idx on public.spare_parts (category_id);
create index spare_parts_stock_idx on public.spare_parts (stock_status);

create table public.spare_part_compatibility (
  id uuid primary key default gen_random_uuid(),
  part_id uuid not null references public.spare_parts (id) on delete cascade,
  category_id uuid not null references public.service_categories (id) on delete cascade,
  brand_id uuid references public.vehicle_brands (id) on delete cascade,
  model_id uuid references public.vehicle_models (id) on delete cascade,
  notes text,
  created_at timestamptz not null default now()
);
create unique index spare_part_compatibility_unique on public.spare_part_compatibility
  (part_id, category_id, coalesce(brand_id, '00000000-0000-0000-0000-000000000000'), coalesce(model_id, '00000000-0000-0000-0000-000000000000'));
create index spare_part_compatibility_model_idx on public.spare_part_compatibility (model_id);
create index spare_part_compatibility_category_idx on public.spare_part_compatibility (category_id, brand_id);

-- ---------------------------------------------------------------- bookings
create type public.service_booking_status as enum
  ('new', 'under-review', 'confirmed', 'vehicle-received', 'inspection', 'in-progress', 'waiting-parts', 'completed', 'cancelled');

create table public.service_bookings (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default private.random_ref('SB'),
  customer_id uuid not null references public.customers (id) on delete cascade,
  profile_id uuid references public.profiles (id) on delete set null,
  employee_id uuid references public.employees (id) on delete set null,
  name text not null,
  phone text not null check (phone ~ '^[6-9][0-9]{9}$'),
  email text,
  category_id uuid not null references public.service_categories (id) on delete restrict,
  brand_id uuid references public.vehicle_brands (id) on delete set null,
  brand_name text not null,
  model_id uuid references public.vehicle_models (id) on delete set null,
  model_name text not null,
  registration_no text check (registration_no is null or char_length(registration_no) <= 20),
  service_id uuid references public.service_catalog (id) on delete set null,
  package_id uuid references public.service_packages (id) on delete set null,
  service_summary text not null check (char_length(service_summary) between 2 and 300),
  preferred_date date not null,
  preferred_time text check (preferred_time in ('morning', 'afternoon', 'evening')),
  problem text not null default '' check (char_length(problem) <= 2000),
  photos text[] not null default '{}' check (cardinality(photos) <= 6),
  location text,
  source public.lead_source not null default 'website',
  status public.service_booking_status not null default 'new',
  estimated_completion date,
  cancelled_reason text,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index service_bookings_status_idx on public.service_bookings (status, created_at desc);
create index service_bookings_employee_idx on public.service_bookings (employee_id, status);
create index service_bookings_customer_idx on public.service_bookings (customer_id);
create index service_bookings_category_idx on public.service_bookings (category_id);

create table public.service_booking_events (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.service_bookings (id) on delete cascade,
  status public.service_booking_status,
  note text,
  visible_to_customer boolean not null default true,
  actor text,
  created_at timestamptz not null default now()
);
create index service_booking_events_booking_idx on public.service_booking_events (booking_id, created_at);

create table public.service_booking_items (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.service_bookings (id) on delete cascade,
  kind text not null check (kind in ('part', 'labour', 'inspection', 'package', 'additional')),
  part_id uuid references public.spare_parts (id) on delete set null,
  service_id uuid references public.service_catalog (id) on delete set null,
  package_id uuid references public.service_packages (id) on delete set null,
  description text not null check (char_length(description) between 1 and 200),
  quantity numeric(8,2) not null default 1 check (quantity > 0),
  unit_price numeric(10,2) not null check (unit_price >= 0),
  gst_rate numeric(5,2) not null default 0 check (gst_rate between 0 and 28),
  amount numeric(12,2) generated always as (round(quantity * unit_price, 2)) stored,
  stock_deducted boolean not null default false,
  created_by text,
  created_at timestamptz not null default now()
);
create index service_booking_items_booking_idx on public.service_booking_items (booking_id);
create index service_booking_items_part_idx on public.service_booking_items (part_id);

create table public.service_inspection_reports (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.service_bookings (id) on delete cascade,
  odometer text,
  findings text not null check (char_length(findings) between 2 and 4000),
  recommendations text,
  visible_to_customer boolean not null default true,
  inspected_by uuid references public.employees (id) on delete set null,
  inspector_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index service_inspection_reports_booking_idx on public.service_inspection_reports (booking_id);

create table public.service_quotations (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.service_bookings (id) on delete cascade,
  ref text not null unique default private.random_ref('Q'),
  kind text not null default 'quotation' check (kind in ('quotation', 'invoice')),
  lines jsonb not null default '[]',
  parts_total numeric(12,2) not null default 0,
  labour_total numeric(12,2) not null default 0,
  inspection_total numeric(12,2) not null default 0,
  package_total numeric(12,2) not null default 0,
  additional_total numeric(12,2) not null default 0,
  gst_total numeric(12,2) not null default 0,
  grand_total numeric(12,2) not null default 0,
  notes text,
  valid_until date,
  status text not null default 'draft' check (status in ('draft', 'sent', 'approved', 'rejected', 'issued', 'paid', 'void')),
  amount_paid numeric(12,2) check (amount_paid >= 0),
  payment_method text,
  sent_at timestamptz,
  decided_at timestamptz,
  paid_at timestamptz,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index service_quotations_booking_idx on public.service_quotations (booking_id);
create index service_quotations_paid_idx on public.service_quotations (paid_at) where status = 'paid';

create table public.spare_part_enquiries (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default private.random_ref('PQ'),
  part_id uuid references public.spare_parts (id) on delete set null,
  part_name text not null check (char_length(part_name) between 2 and 150),
  part_number text,
  category_id uuid references public.service_categories (id) on delete set null,
  brand_name text,
  model_name text,
  quantity integer not null default 1 check (quantity between 1 and 999),
  name text not null,
  phone text not null check (phone ~ '^[6-9][0-9]{9}$'),
  message text,
  customer_id uuid references public.customers (id) on delete set null,
  employee_id uuid references public.employees (id) on delete set null,
  status text not null default 'new' check (status in ('new', 'available', 'quoted', 'unavailable', 'closed')),
  availability text,
  quoted_price numeric(10,2) check (quoted_price >= 0),
  response text,
  responded_by text,
  responded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index spare_part_enquiries_status_idx on public.spare_part_enquiries (status, created_at desc);
create index spare_part_enquiries_part_idx on public.spare_part_enquiries (part_id);
create index spare_part_enquiries_customer_idx on public.spare_part_enquiries (customer_id);

create table public.service_feedback (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.service_bookings (id) on delete cascade,
  customer_id uuid references public.customers (id) on delete set null,
  rating smallint not null check (rating between 1 and 5),
  comment text check (char_length(comment) <= 1500),
  published boolean not null default false,
  reply text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index service_feedback_customer_idx on public.service_feedback (customer_id);

-- failed tracking lookups, to stop guessing references
create table public.service_track_attempts (
  id bigint generated always as identity primary key,
  ref text not null,
  ok boolean not null,
  created_at timestamptz not null default now()
);
create index service_track_attempts_idx on public.service_track_attempts (ref, created_at);

-- updated_at triggers
do $$ declare t text; begin
  foreach t in array array['service_categories', 'vehicle_brands', 'vehicle_models', 'service_catalog', 'service_packages', 'spare_part_categories',
    'spare_parts', 'service_bookings', 'service_inspection_reports', 'service_quotations', 'spare_part_enquiries', 'service_feedback'] loop
    execute format('create trigger %I before update on public.%I for each row execute function private.touch_updated_at()', t || '_touch', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- access helpers
/** Staff member who may work on this booking: owner, the assigned employee, their manager, or any manager for unassigned bookings. */
create or replace function private.can_manage_booking(p_booking uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.service_bookings b
    where b.id = p_booking
      and (private.is_owner()
        or private.can_see_employee(b.employee_id)
        or (b.employee_id is null and private.my_profile_role() = 'manager'))
  )
$$;

create or replace function private.is_my_booking(p_booking uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.service_bookings b where b.id = p_booking and b.customer_id = private.my_customer_id())
$$;

create or replace function private.service_actor() returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(private.actor_name(), 'Website')
$$;

-- ---------------------------------------------------------------- RLS
alter table public.service_categories enable row level security;
alter table public.vehicle_brands enable row level security;
alter table public.vehicle_models enable row level security;
alter table public.service_catalog enable row level security;
alter table public.service_catalog_models enable row level security;
alter table public.service_packages enable row level security;
alter table public.spare_part_categories enable row level security;
alter table public.spare_parts enable row level security;
alter table public.spare_part_compatibility enable row level security;
alter table public.service_bookings enable row level security;
alter table public.service_booking_events enable row level security;
alter table public.service_booking_items enable row level security;
alter table public.service_inspection_reports enable row level security;
alter table public.service_quotations enable row level security;
alter table public.spare_part_enquiries enable row level security;
alter table public.service_feedback enable row level security;
alter table public.service_track_attempts enable row level security;

-- catalogue: everyone reads what is published, staff read everything, the owner edits
do $$ declare t text; begin
  foreach t in array array['service_categories', 'vehicle_brands', 'vehicle_models', 'service_catalog', 'service_packages', 'spare_part_categories', 'spare_parts'] loop
    execute format('create policy "published or staff" on public.%I for select to anon, authenticated using (published or (select private.is_staff()))', t);
    execute format('create policy "owner inserts" on public.%I for insert to authenticated with check ((select private.is_owner()))', t);
    execute format('create policy "owner updates" on public.%I for update to authenticated using ((select private.is_owner())) with check ((select private.is_owner()))', t);
    execute format('create policy "owner deletes" on public.%I for delete to authenticated using ((select private.is_owner()))', t);
  end loop;
  foreach t in array array['service_catalog_models', 'spare_part_compatibility'] loop
    execute format('create policy "readable" on public.%I for select to anon, authenticated using (true)', t);
    execute format('create policy "owner inserts" on public.%I for insert to authenticated with check ((select private.is_owner()))', t);
    execute format('create policy "owner updates" on public.%I for update to authenticated using ((select private.is_owner())) with check ((select private.is_owner()))', t);
    execute format('create policy "owner deletes" on public.%I for delete to authenticated using ((select private.is_owner()))', t);
  end loop;
end $$;

-- stock and prices may also be updated by managers (not deletes or new parts)
create policy "managers update stock" on public.spare_parts for update to authenticated
  using ((select private.my_profile_role()) = 'manager') with check ((select private.my_profile_role()) = 'manager');

-- bookings
create policy "bookings in scope" on public.service_bookings for select to authenticated
  using ((select private.is_owner()) or (select private.can_see_employee(employee_id))
      or (employee_id is null and (select private.my_profile_role()) = 'manager')
      or customer_id = (select private.my_customer_id()));
create policy "staff update bookings in scope" on public.service_bookings for update to authenticated
  using ((select private.is_owner()) or (select private.can_see_employee(employee_id)) or (employee_id is null and (select private.my_profile_role()) = 'manager'))
  with check ((select private.is_staff()));
create policy "owner deletes bookings" on public.service_bookings for delete to authenticated using ((select private.is_owner()));

-- only owner/managers reassign; nobody but the owner rewrites who the booking belongs to
create or replace function private.guard_service_booking()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'completed' and old.status <> 'completed' then new.completed_at := coalesce(new.completed_at, now()); end if;
  if new.status <> 'completed' then new.completed_at := null; end if;
  if (select auth.uid()) is null or current_setting('lw.system', true) = 'on' or private.is_owner() then return new; end if;
  if new.customer_id is distinct from old.customer_id or new.phone is distinct from old.phone or new.ref is distinct from old.ref or new.profile_id is distinct from old.profile_id then
    raise exception 'Only the owner can change who a booking belongs to';
  end if;
  if new.employee_id is distinct from old.employee_id then
    if private.my_profile_role() <> 'manager' then raise exception 'Only the owner or a manager can assign bookings'; end if;
    if new.employee_id is not null and not private.can_see_employee(new.employee_id) then raise exception 'You can only assign bookings to your own team'; end if;
  end if;
  return new;
end $$;
create trigger service_bookings_guard before update on public.service_bookings for each row execute function private.guard_service_booking();

-- timeline, notifications and stock on status changes
create or replace function private.on_service_booking_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  label text := initcap(replace(new.status::text, '-', ' '));
begin
  if tg_op = 'INSERT' then
    insert into public.service_booking_events (booking_id, status, note, actor) values (new.id, new.status, 'Booking received', private.service_actor());
    return new;
  end if;
  if new.status is distinct from old.status then
    if new.status = 'completed' and old.status <> 'completed' then
      -- parts fitted come out of stock once
      update public.spare_parts p set stock_qty = greatest(p.stock_qty - ceil(i.qty)::int, 0)
      from (select part_id, sum(quantity) qty from public.service_booking_items
            where booking_id = new.id and kind = 'part' and part_id is not null and not stock_deducted group by part_id) i
      where p.id = i.part_id;
      update public.service_booking_items set stock_deducted = true where booking_id = new.id and kind = 'part' and part_id is not null;
    end if;
    insert into public.service_booking_events (booking_id, status, note, actor)
    values (new.id, new.status, case when new.status = 'cancelled' then nullif(new.cancelled_reason, '') end, private.service_actor());
    perform private.notify('customer', new.customer_id, 'Service update: ' || label,
      new.ref || ' · ' || new.brand_name || ' ' || new.model_name || ' is now ' || lower(label) || '.', 'service', '/app/customer/service');
  end if;
  if new.employee_id is distinct from old.employee_id and new.employee_id is not null then
    perform private.notify('employee', new.employee_id, 'Service booking assigned', new.ref || ' · ' || new.name || ' · ' || new.brand_name || ' ' || new.model_name, 'service', '/app/employee/service-leads');
  end if;
  return new;
end $$;
create trigger service_bookings_after_insert after insert on public.service_bookings for each row execute function private.on_service_booking_change();
create trigger service_bookings_after_update after update of status, employee_id on public.service_bookings for each row execute function private.on_service_booking_change();

-- booking children: staff in scope manage; customers read what is meant for them
create policy "events in scope" on public.service_booking_events for select to authenticated
  using ((select private.can_manage_booking(booking_id)) or (visible_to_customer and (select private.is_my_booking(booking_id))));
create policy "staff add events" on public.service_booking_events for insert to authenticated with check ((select private.can_manage_booking(booking_id)));

create policy "items in scope" on public.service_booking_items for select to authenticated
  using ((select private.can_manage_booking(booking_id)) or (select private.is_my_booking(booking_id)));
create policy "staff add items" on public.service_booking_items for insert to authenticated with check ((select private.can_manage_booking(booking_id)));
create policy "staff edit items" on public.service_booking_items for update to authenticated
  using ((select private.can_manage_booking(booking_id)) and not stock_deducted) with check ((select private.can_manage_booking(booking_id)));
create policy "staff remove items" on public.service_booking_items for delete to authenticated using ((select private.can_manage_booking(booking_id)) and not stock_deducted);

create policy "reports in scope" on public.service_inspection_reports for select to authenticated
  using ((select private.can_manage_booking(booking_id)) or (visible_to_customer and (select private.is_my_booking(booking_id))));
create policy "staff add reports" on public.service_inspection_reports for insert to authenticated with check ((select private.can_manage_booking(booking_id)));
create policy "staff edit reports" on public.service_inspection_reports for update to authenticated
  using ((select private.can_manage_booking(booking_id))) with check ((select private.can_manage_booking(booking_id)));
create policy "staff remove reports" on public.service_inspection_reports for delete to authenticated using ((select private.can_manage_booking(booking_id)));

-- quotations are created and changed only through the functions below
create policy "quotations in scope" on public.service_quotations for select to authenticated
  using ((select private.can_manage_booking(booking_id))
      or (status in ('sent', 'approved', 'rejected', 'issued', 'paid') and (select private.is_my_booking(booking_id))));

create policy "part enquiries for staff or owner of enquiry" on public.spare_part_enquiries for select to authenticated
  using ((select private.is_staff()) or customer_id = (select private.my_customer_id()));
create policy "staff answer part enquiries" on public.spare_part_enquiries for update to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));
create policy "owner deletes part enquiries" on public.spare_part_enquiries for delete to authenticated using ((select private.is_owner()));

create policy "feedback for staff or its author" on public.service_feedback for select to authenticated
  using ((select private.is_staff()) or customer_id = (select private.my_customer_id()));
create policy "owner moderates feedback" on public.service_feedback for update to authenticated
  using ((select private.is_owner())) with check ((select private.is_owner()));
create policy "owner deletes feedback" on public.service_feedback for delete to authenticated using ((select private.is_owner()));

-- ---------------------------------------------------------------- public functions
/** Website / walk-in booking. Returns the booking reference. */
create or replace function public.submit_service_booking(p jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_cat public.service_categories;
  v_brand public.vehicle_brands;
  v_model public.vehicle_models;
  v_service public.service_catalog;
  v_package public.service_packages;
  v_cust public.customers;
  v_brand_name text := trim(coalesce(p->>'brand_name', ''));
  v_model_name text := trim(coalesce(p->>'model_name', ''));
  v_date date;
  v_photos text[] := coalesce((select array_agg(x) from jsonb_array_elements_text(coalesce(p->'photos', '[]')) x), '{}');
  v_summary text := trim(coalesce(p->>'service_summary', ''));
  v_staff boolean := private.is_staff();
  v_emp uuid;
  v_ref text;
  v_id uuid;
  v_auto boolean;
begin
  select * into v_cat from public.service_categories where (slug = p->>'category' or id::text = p->>'category') and (published or v_staff);
  if not found then raise exception 'Choose a vehicle category' using errcode = '22023'; end if;

  if nullif(p->>'brand_id', '') is not null then
    select * into v_brand from public.vehicle_brands where id = (p->>'brand_id')::uuid;
    if found then v_brand_name := v_brand.name; end if;
  end if;
  if nullif(p->>'model_id', '') is not null then
    select * into v_model from public.vehicle_models where id = (p->>'model_id')::uuid and category_id = v_cat.id;
    if found then v_model_name := v_model.name;
      if v_brand.id is null then select * into v_brand from public.vehicle_brands where id = v_model.brand_id; v_brand_name := v_brand.name; end if;
    end if;
  end if;
  if char_length(v_brand_name) < 1 then raise exception 'Enter the vehicle brand' using errcode = '22023'; end if;
  if char_length(v_model_name) < 1 then raise exception 'Enter the vehicle model' using errcode = '22023'; end if;

  if nullif(p->>'service_id', '') is not null then
    select * into v_service from public.service_catalog where id = (p->>'service_id')::uuid and (published or v_staff);
  end if;
  if nullif(p->>'package_id', '') is not null then
    select * into v_package from public.service_packages where id = (p->>'package_id')::uuid and (published or v_staff);
  end if;
  if v_summary = '' then v_summary := coalesce(v_package.name, v_service.name, ''); end if;
  if char_length(v_summary) < 2 then raise exception 'Choose or describe the service you need' using errcode = '22023'; end if;

  begin v_date := (p->>'preferred_date')::date; exception when others then v_date := null; end;
  if v_date is null or v_date < current_date then raise exception 'Choose a preferred date from today onwards' using errcode = '22023'; end if;
  if v_date > current_date + 120 then raise exception 'Choose a date within the next 4 months' using errcode = '22023'; end if;
  if exists (select 1 from unnest(v_photos) x where x !~ '^uploads/[0-9a-f-]{36}/[A-Za-z0-9._-]{1,80}$') then
    raise exception 'Photo upload is not valid' using errcode = '22023';
  end if;
  if nullif(p->>'email', '') is not null and (p->>'email') !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Enter a valid email or leave it empty' using errcode = '22023';
  end if;

  -- staff booking a walk-in customer must not attach it to themselves
  v_cust := private.ensure_customer(p->>'name', p->>'phone', p->>'location', 'service');
  select coalesce(auto_assign, true) into v_auto from public.settings where id;
  v_emp := case when coalesce(v_auto, true) then v_cust.employee_id end;

  insert into public.service_bookings (customer_id, profile_id, employee_id, name, phone, email, category_id, brand_id, brand_name, model_id, model_name,
    registration_no, service_id, package_id, service_summary, preferred_date, preferred_time, problem, photos, location, source)
  values (v_cust.id, case when private.my_customer_id() is not null then (select auth.uid()) end, v_emp,
    case when private.my_customer_id() is not null then v_cust.name else left(trim(p->>'name'), 80) end,
    v_cust.phone, nullif(lower(trim(p->>'email')), ''), v_cat.id, v_brand.id, left(v_brand_name, 60), v_model.id, left(v_model_name, 80),
    nullif(upper(regexp_replace(coalesce(p->>'registration_no', ''), '[^A-Za-z0-9 -]', '', 'g')), ''),
    v_service.id, v_package.id, left(v_summary, 300), v_date, nullif(p->>'preferred_time', ''), left(coalesce(p->>'problem', ''), 2000), v_photos,
    coalesce(nullif(p->>'location', ''), v_cust.location),
    case when v_staff and (p->>'source') in ('walk-in', 'phone', 'whatsapp', 'referral', 'facebook') then (p->>'source')::public.lead_source else 'website' end)
  returning id, ref into v_id, v_ref;

  if v_cust.email is null and nullif(p->>'email', '') is not null then
    update public.customers set email = lower(trim(p->>'email')) where id = v_cust.id;
  end if;
  perform private.notify('owner', null, 'New service booking', v_ref || ' · ' || v_cust.name || ' · ' || v_brand_name || ' ' || v_model_name, 'service', '/app/owner/service-centre/bookings/' || v_id);
  if v_emp is not null then
    perform private.notify('employee', v_emp, 'New service booking', v_ref || ' · ' || v_cust.name || ' — ' || v_summary, 'service', '/app/employee/service-leads');
  end if;
  perform private.log('booked service', v_ref || ' (' || v_cust.name || ')');
  return v_ref;
end $$;

/** Old website form → new booking (kept so nothing that still calls it breaks). */
create or replace function public.submit_service_request(p_name text, p_phone text, p_vehicle_type public.vehicle_category, p_brand text, p_model text,
  p_requirement text, p_preferred_date date, p_location text default null, p_notes text default '')
returns text language sql security definer set search_path = '' as $$
  select public.submit_service_booking(jsonb_build_object(
    'name', p_name, 'phone', p_phone,
    'category', (select slug from public.service_categories where vehicle_category = p_vehicle_type),
    'brand_name', p_brand, 'model_name', p_model, 'service_summary', p_requirement,
    'preferred_date', p_preferred_date, 'location', p_location, 'problem', coalesce(p_notes, '')))
$$;

/** Customer tracking: reference + the booking's mobile number (or a signed-in owner of the booking). */
create or replace function public.track_service_booking(p_ref text, p_phone text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_ref text := upper(trim(coalesce(p_ref, '')));
  v_phone text := private.normalize_phone(coalesce(p_phone, ''));
  b public.service_bookings;
begin
  if (select count(*) from public.service_track_attempts where ref = v_ref and not ok and created_at > now() - interval '1 hour') >= 8 then
    raise exception 'Too many attempts for this booking. Please try again in an hour or call us.' using errcode = '22023';
  end if;
  select * into b from public.service_bookings where ref = v_ref;
  if not found or not coalesce(b.phone = v_phone or b.customer_id = private.my_customer_id() or private.can_manage_booking(b.id), false) then
    insert into public.service_track_attempts (ref, ok) values (left(v_ref, 20), false);
    raise exception 'No booking matches that reference and mobile number' using errcode = '22023';
  end if;
  insert into public.service_track_attempts (ref, ok) values (v_ref, true);
  return jsonb_build_object(
    'ref', b.ref, 'status', b.status, 'name', b.name, 'created_at', b.created_at,
    'category', (select name from public.service_categories where id = b.category_id),
    'brand', b.brand_name, 'model', b.model_name, 'registration_no', b.registration_no,
    'service', b.service_summary, 'problem', b.problem, 'preferred_date', b.preferred_date, 'preferred_time', b.preferred_time,
    'estimated_completion', b.estimated_completion, 'completed_at', b.completed_at, 'cancelled_reason', b.cancelled_reason,
    'events', coalesce((select jsonb_agg(jsonb_build_object('status', e.status, 'note', e.note, 'at', e.created_at) order by e.created_at)
                        from public.service_booking_events e where e.booking_id = b.id and e.visible_to_customer), '[]'),
    'inspections', coalesce((select jsonb_agg(jsonb_build_object('findings', r.findings, 'recommendations', r.recommendations, 'odometer', r.odometer, 'at', r.created_at) order by r.created_at)
                        from public.service_inspection_reports r where r.booking_id = b.id and r.visible_to_customer), '[]'),
    'parts', coalesce((select jsonb_agg(jsonb_build_object('description', i.description, 'quantity', i.quantity) order by i.created_at)
                        from public.service_booking_items i where i.booking_id = b.id and i.kind = 'part'), '[]'),
    'quotations', coalesce((select jsonb_agg(jsonb_build_object('id', q.id, 'ref', q.ref, 'kind', q.kind, 'status', q.status, 'lines', q.lines,
                        'parts_total', q.parts_total, 'labour_total', q.labour_total, 'inspection_total', q.inspection_total, 'package_total', q.package_total,
                        'additional_total', q.additional_total, 'gst_total', q.gst_total, 'grand_total', q.grand_total, 'notes', q.notes,
                        'valid_until', q.valid_until, 'amount_paid', q.amount_paid, 'paid_at', q.paid_at, 'created_at', q.created_at) order by q.created_at)
                        from public.service_quotations q where q.booking_id = b.id and q.status in ('sent', 'approved', 'rejected', 'issued', 'paid')), '[]'),
    'feedback', (select jsonb_build_object('rating', f.rating, 'comment', f.comment) from public.service_feedback f where f.booking_id = b.id)
  );
end $$;

/** Customer approves or declines a quotation (same proof as tracking). */
create or replace function public.respond_service_quotation(p_ref text, p_phone text, p_quotation uuid, p_approve boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare b public.service_bookings; q public.service_quotations;
begin
  perform public.track_service_booking(p_ref, p_phone); -- same checks and rate limit
  select * into b from public.service_bookings where ref = upper(trim(p_ref));
  select * into q from public.service_quotations where id = p_quotation and booking_id = b.id and kind = 'quotation' and status = 'sent';
  if not found then raise exception 'This quotation can no longer be changed' using errcode = '22023'; end if;
  update public.service_quotations set status = case when p_approve then 'approved' else 'rejected' end, decided_at = now() where id = q.id;
  insert into public.service_booking_events (booking_id, note, actor) values (b.id, 'Quotation ' || q.ref || case when p_approve then ' approved' else ' declined' end || ' by customer', b.name);
  perform private.notify('owner', null, 'Quotation ' || case when p_approve then 'approved' else 'declined' end, b.ref || ' · ' || q.ref || ' · ' || b.name, 'service', '/app/owner/service-centre/bookings/' || b.id);
  if b.employee_id is not null then
    perform private.notify('employee', b.employee_id, 'Quotation ' || case when p_approve then 'approved' else 'declined' end, b.ref || ' · ' || b.name, 'service', '/app/employee/service-leads');
  end if;
end $$;

/** Feedback after a completed service. */
create or replace function public.submit_service_feedback(p_ref text, p_phone text, p_rating int, p_comment text)
returns void language plpgsql security definer set search_path = '' as $$
declare b public.service_bookings;
begin
  perform public.track_service_booking(p_ref, p_phone);
  select * into b from public.service_bookings where ref = upper(trim(p_ref));
  if b.status <> 'completed' then raise exception 'Feedback opens once the service is completed' using errcode = '22023'; end if;
  if p_rating not between 1 and 5 then raise exception 'Choose a rating from 1 to 5' using errcode = '22023'; end if;
  insert into public.service_feedback (booking_id, customer_id, rating, comment) values (b.id, b.customer_id, p_rating, nullif(left(trim(coalesce(p_comment, '')), 1500), ''))
  on conflict (booking_id) do update set rating = excluded.rating, comment = excluded.comment, published = false;
  perform private.notify('owner', null, 'New service feedback', b.ref || ' · ' || p_rating || '★ · ' || b.name, 'feedback', '/app/owner/service-centre?tab=feedback');
end $$;

/** Request a spare part (from the catalogue or a free-text request). */
create or replace function public.request_spare_part(p jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_part public.spare_parts;
  v_cust public.customers;
  v_ref text;
  v_qty int;
begin
  if nullif(p->>'part_id', '') is not null then
    select * into v_part from public.spare_parts where id = (p->>'part_id')::uuid and published;
  end if;
  begin v_qty := coalesce((p->>'quantity')::int, 1); exception when others then v_qty := 0; end;
  if v_qty not between 1 and 999 then raise exception 'Quantity must be between 1 and 999' using errcode = '22023'; end if;
  if char_length(trim(coalesce(v_part.name, p->>'part_name', ''))) < 2 then raise exception 'Enter the part name' using errcode = '22023'; end if;
  v_cust := private.ensure_customer(p->>'name', p->>'phone', p->>'location', 'parts');
  insert into public.spare_part_enquiries (part_id, part_name, part_number, category_id, brand_name, model_name, quantity, name, phone, message, customer_id, employee_id)
  values (v_part.id, left(coalesce(v_part.name, trim(p->>'part_name')), 150), left(coalesce(v_part.sku, nullif(trim(p->>'part_number'), '')), 60),
    (select id from public.service_categories where slug = p->>'category'),
    left(nullif(trim(p->>'brand_name'), ''), 60), left(nullif(trim(p->>'model_name'), ''), 80), v_qty, v_cust.name, v_cust.phone,
    left(nullif(trim(p->>'message'), ''), 1000), v_cust.id, v_cust.employee_id)
  returning ref into v_ref;
  perform private.notify('owner', null, 'Spare part request', v_ref || ' · ' || coalesce(v_part.name, p->>'part_name') || ' × ' || v_qty || ' · ' || v_cust.name, 'enquiry', '/app/owner/service-centre?tab=enquiries');
  perform private.log('requested a spare part', v_ref || ' (' || v_cust.name || ')');
  return v_ref;
end $$;

/** Public testimonials: published service feedback with first name only. */
create or replace function public.service_testimonials(p_limit int default 12)
returns table (name text, rating smallint, comment text, category text, vehicle text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select split_part(b.name, ' ', 1) || coalesce(' ' || left(nullif(split_part(b.name, ' ', 2), ''), 1) || '.', ''),
         f.rating, f.comment, c.name, b.brand_name || ' ' || b.model_name, f.created_at
  from public.service_feedback f
  join public.service_bookings b on b.id = f.booking_id
  join public.service_categories c on c.id = b.category_id
  where f.published and f.comment is not null
  order by f.created_at desc limit least(greatest(p_limit, 1), 50)
$$;

-- ---------------------------------------------------------------- staff functions
/** Snapshot the job card into a quotation or invoice. */
create or replace function public.create_service_quotation(p_booking uuid, p_kind text default 'quotation', p_notes text default null, p_valid_until date default null, p_send boolean default false)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  b public.service_bookings;
  v_id uuid;
  v_lines jsonb;
  v_status text;
begin
  if not private.can_manage_booking(p_booking) then raise exception 'You cannot quote on this booking' using errcode = '42501'; end if;
  if p_kind not in ('quotation', 'invoice') then raise exception 'Unknown document type' using errcode = '22023'; end if;
  select * into b from public.service_bookings where id = p_booking;
  select jsonb_agg(jsonb_build_object('kind', kind, 'description', description, 'quantity', quantity, 'unit_price', unit_price,
           'gst_rate', gst_rate, 'amount', amount, 'gst', round(amount * gst_rate / 100, 2)) order by created_at) into v_lines
  from public.service_booking_items where booking_id = p_booking;
  if v_lines is null then raise exception 'Add parts or charges to the job card first' using errcode = '22023'; end if;
  v_status := case when p_kind = 'invoice' then 'issued' when p_send then 'sent' else 'draft' end;
  insert into public.service_quotations (booking_id, kind, lines, parts_total, labour_total, inspection_total, package_total, additional_total, gst_total, grand_total,
    notes, valid_until, status, sent_at, created_by)
  select p_booking, p_kind, v_lines,
    coalesce(sum(amount) filter (where kind = 'part'), 0), coalesce(sum(amount) filter (where kind = 'labour'), 0),
    coalesce(sum(amount) filter (where kind = 'inspection'), 0), coalesce(sum(amount) filter (where kind = 'package'), 0),
    coalesce(sum(amount) filter (where kind = 'additional'), 0), coalesce(sum(round(amount * gst_rate / 100, 2)), 0),
    coalesce(sum(amount), 0) + coalesce(sum(round(amount * gst_rate / 100, 2)), 0),
    nullif(trim(coalesce(p_notes, '')), ''), p_valid_until, v_status, case when v_status in ('sent', 'issued') then now() end, private.service_actor()
  from public.service_booking_items where booking_id = p_booking
  returning id into v_id;
  if v_status in ('sent', 'issued') then
    insert into public.service_booking_events (booking_id, note, actor)
    values (p_booking, case when p_kind = 'invoice' then 'Final invoice issued' else 'Quotation sent for approval' end, private.service_actor());
    perform private.notify('customer', b.customer_id, case when p_kind = 'invoice' then 'Your service invoice is ready' else 'Quotation ready for approval' end,
      b.ref || ' · ' || b.brand_name || ' ' || b.model_name, 'service', '/app/customer/service');
  end if;
  return v_id;
end $$;

/** Send a draft, void a document, or record a payment against an invoice. */
create or replace function public.update_service_quotation(p_quotation uuid, p_action text, p_amount numeric default null, p_method text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare q public.service_quotations; b public.service_bookings;
begin
  select * into q from public.service_quotations where id = p_quotation;
  if not found or not private.can_manage_booking(q.booking_id) then raise exception 'Not allowed' using errcode = '42501'; end if;
  select * into b from public.service_bookings where id = q.booking_id;
  if p_action = 'send' and q.status = 'draft' then
    update public.service_quotations set status = 'sent', sent_at = now() where id = q.id;
    insert into public.service_booking_events (booking_id, note, actor) values (q.booking_id, 'Quotation sent for approval', private.service_actor());
    perform private.notify('customer', b.customer_id, 'Quotation ready for approval', b.ref || ' · ' || b.brand_name || ' ' || b.model_name, 'service', '/app/customer/service');
  elsif p_action = 'void' and q.status <> 'paid' then
    update public.service_quotations set status = 'void' where id = q.id;
  elsif p_action = 'paid' and q.kind = 'invoice' and q.status in ('issued', 'paid') then
    if private.my_profile_role() not in ('owner', 'manager') then raise exception 'Only the owner or a manager records payments' using errcode = '42501'; end if;
    if p_amount is null or p_amount <= 0 then raise exception 'Enter the amount received' using errcode = '22023'; end if;
    update public.service_quotations set status = 'paid', amount_paid = p_amount, payment_method = nullif(trim(coalesce(p_method, '')), ''), paid_at = now() where id = q.id;
    insert into public.service_booking_events (booking_id, note, actor, visible_to_customer) values (q.booking_id, 'Payment received', private.service_actor(), true);
  else
    raise exception 'That change is not possible for this document' using errcode = '22023';
  end if;
end $$;

revoke all on function public.create_service_quotation(uuid, text, text, date, boolean) from public, anon;
revoke all on function public.update_service_quotation(uuid, text, numeric, text) from public, anon;
grant execute on function public.create_service_quotation(uuid, text, text, date, boolean) to authenticated;
grant execute on function public.update_service_quotation(uuid, text, numeric, text) to authenticated;
grant execute on function public.submit_service_booking(jsonb), public.track_service_booking(text, text), public.respond_service_quotation(text, text, uuid, boolean),
  public.submit_service_feedback(text, text, int, text), public.request_spare_part(jsonb), public.service_testimonials(int) to anon, authenticated;
grant execute on function private.touch_updated_at(), private.random_ref(text), private.can_manage_booking(uuid), private.is_my_booking(uuid), private.service_actor() to anon, authenticated;

-- ---------------------------------------------------------------- storage
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('catalog-media', 'catalog-media', true, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
       ('booking-photos', 'booking-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "catalog media: public read" on storage.objects for select to anon, authenticated using (bucket_id = 'catalog-media');
create policy "catalog media: owner uploads" on storage.objects for insert to authenticated with check (bucket_id = 'catalog-media' and (select private.is_owner()));
create policy "catalog media: owner updates" on storage.objects for update to authenticated using (bucket_id = 'catalog-media' and (select private.is_owner()));
create policy "catalog media: owner deletes" on storage.objects for delete to authenticated using (bucket_id = 'catalog-media' and (select private.is_owner()));
-- anyone booking may upload photos into a fresh uploads/<uuid>/ folder; only staff can view them
create policy "booking photos: upload" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'booking-photos' and (storage.foldername(name))[1] = 'uploads' and array_length(storage.foldername(name), 1) = 2);
create policy "booking photos: staff read" on storage.objects for select to authenticated using (bucket_id = 'booking-photos' and (select private.is_staff()));
create policy "booking photos: owner deletes" on storage.objects for delete to authenticated using (bucket_id = 'booking-photos' and (select private.is_owner()));

-- ---------------------------------------------------------------- replace the old service_requests table
insert into public.service_categories (slug, vehicle_category, name, tagline, image_url, sort) values
  ('tractors', 'tractor', 'Tractors', 'Farm tractors of every size', '/images/cat-tractor.webp', 1),
  ('cars', 'car', 'Cars & four-wheelers', 'Hatchbacks, sedans, SUVs and MUVs', '/images/cat-four-wheelers.webp', 2),
  ('harvesters', 'harvester', 'Harvesters', 'Combine harvesters before and after the season', '/images/cat-harvester.webp', 3),
  ('jcb', 'jcb', 'JCB & construction equipment', 'Backhoe loaders and site machines', '/images/cat-jcb.webp', 4),
  ('matador', 'matador', 'Matador vehicles', 'Matadors and passenger vans', '/images/cat-matador.webp', 5),
  ('pickups', 'pickup', 'Pickup vehicles', 'Pickups and light commercial vehicles', '/images/cat-pickup.webp', 6);

insert into public.service_bookings (customer_id, employee_id, name, phone, category_id, brand_name, model_name, service_summary, preferred_date, problem, location,
  status, created_at, estimated_completion)
select r.customer_id, r.employee_id, c.name, c.phone, sc.id, r.brand, r.model, r.requirement, r.preferred_date, r.notes, r.location,
  (case r.status when 'requested' then 'new' when 'scheduled' then 'confirmed' when 'in-progress' then 'in-progress' else r.status::text end)::public.service_booking_status,
  r.created_at, null
from public.service_requests r join public.customers c on c.id = r.customer_id join public.service_categories sc on sc.vehicle_category = r.vehicle_type;

drop trigger if exists whatsapp_service on public.service_requests;
drop table public.service_requests;
create trigger whatsapp_service after insert on public.service_bookings for each row execute function private.queue_whatsapp('service');

-- ---------------------------------------------------------------- starting catalogue (types only — no prices)
insert into public.service_catalog (category_id, name, service_group, description, requires_inspection, sort, published)
select c.id, s.name, s.grp, s.descr, true, s.sort, true
from public.service_categories c
cross join (values
  ('Preventive maintenance', 'preventive', 'Scheduled check-up, oil and filter change, greasing and a safety inspection.', 1),
  ('Engine servicing', 'engine', 'Diagnosis and repair of starting, power, smoke, overheating and oil-leak problems.', 2),
  ('Electrical servicing', 'electrical', 'Wiring, lights, starter motor, alternator and instrument faults.', 3),
  ('Brake & clutch repair', 'brake-clutch', 'Brake adjustment and lining or pad replacement, clutch plate and pressure-plate work.', 4),
  ('Transmission repair', 'transmission', 'Gearbox, differential and drive-line noises, slipping and hard shifting.', 5),
  ('Battery services', 'battery', 'Battery testing, charging, terminal cleaning and replacement.', 6),
  ('Tyre & wheel services', 'tyre-wheel', 'Puncture repair, tyre fitting, wheel alignment and balancing where applicable.', 7)
) as s(name, grp, descr, sort);

insert into public.service_catalog (category_id, name, service_group, description, requires_inspection, sort, published)
select c.id, 'Hydraulics & lift repair', 'hydraulics', 'Hydraulic pump, lift, cylinder and hose problems.', true, 8, true
from public.service_categories c where c.slug in ('tractors', 'harvesters', 'jcb');

insert into public.service_packages (name, description, sort, published) values
  ('Basic Maintenance', null, 1, false),
  ('Standard Servicing', null, 2, false),
  ('Premium Servicing', null, 3, false),
  ('Complete Engine Checkup', null, 4, false),
  ('Seasonal Maintenance', null, 5, false),
  ('Tractor Maintenance Package', null, 6, false),
  ('Commercial Vehicle Maintenance', null, 7, false);
update public.service_packages set category_id = (select id from public.service_categories where slug = 'tractors') where name = 'Tractor Maintenance Package';

insert into public.spare_part_categories (slug, name, sort) values
  ('engine', 'Engine components', 1), ('brakes', 'Brake components', 2), ('clutch', 'Clutch components', 3),
  ('transmission', 'Transmission components', 4), ('filters', 'Filters', 5), ('batteries', 'Batteries', 6),
  ('electrical', 'Electrical components', 7), ('tyres', 'Tyres and tubes', 8), ('lubricants', 'Lubricants and oils', 9),
  ('body', 'Body components', 10), ('hydraulics', 'Hydraulic components', 11), ('steering-suspension', 'Steering and suspension', 12),
  ('agri-machinery', 'Agricultural machinery parts', 13);

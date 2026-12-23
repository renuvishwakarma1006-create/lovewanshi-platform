-- =====================================================================
-- Banking & Finance Partners directory, finance enquiries, partner portal
-- and RC limit management.
--
--  * public.banks is ADAPTED into public.finance_partners (same ids, so
--    profiles.bank_id, finance_applications.bank_id and gold_leads.bank_id
--    keep working). The 6 starter sample banks with invented rates are removed.
--  * The public never reads these tables directly: public.finance_directory()
--    returns only published, verified information.
--  * Nothing about lenders' products, rates, eligibility or logos is marked
--    verified here. Products named in the client brief are stored as
--    "awaiting verification" and stay hidden until the owner verifies them.
-- =====================================================================

-- ---------------------------------------------------------------- partners (adapted from banks)
delete from public.banks b
where b.name in ('State Bank of India', 'Bank of Baroda', 'HDFC Bank', 'Mahindra Finance', 'Punjab National Bank', 'Muthoot Finance')
  and not exists (select 1 from public.finance_applications f where f.bank_id = b.id)
  and not exists (select 1 from public.gold_leads g where g.bank_id = b.id)
  and not exists (select 1 from public.profiles p where p.bank_id = b.id);

alter table public.banks rename to finance_partners;
alter table public.finance_partners rename column name to display_name;
alter table public.finance_partners
  drop column if exists branch, drop column if exists contact_person, drop column if exists phone,
  drop column if exists color, drop column if exists rate, drop column if exists products,
  add column legal_name text,
  add column slug text,
  add column aliases text[] not null default '{}',
  add column company_type text not null default 'unverified'
    check (company_type in ('private_bank', 'public_bank', 'small_finance_bank', 'nbfc', 'finance_company', 'unverified')),
  add column logo_url text,
  add column logo_authorized boolean not null default false,
  add column description text,
  add column official_website text check (official_website is null or official_website ~ '^https://[^\s]+$'),
  add column official_contact_url text check (official_contact_url is null or official_contact_url ~ '^https://[^\s]+$'),
  add column customer_support_url text check (customer_support_url is null or customer_support_url ~ '^https://[^\s]+$'),
  add column identity_confirmed boolean not null default false,
  add column verification_status text not null default 'unverified'
    check (verification_status in ('unverified', 'information_pending', 'official_verified', 'partnership_confirmed', 'published')),
  add column partnership_status text not null default 'not_confirmed' check (partnership_status in ('not_confirmed', 'confirmed', 'ended')),
  add column public_visibility boolean not null default false,
  add column last_verified_at date,
  add column eligibility_customer_categories text,
  add column eligibility_business text,
  add column eligibility_age text,
  add column eligibility_credit text,
  add column eligibility_locations text,
  add column internal_notes text,
  add column sort int not null default 0,
  add column updated_at timestamptz not null default now();
alter table public.finance_partners alter column short_name drop not null;
update public.finance_partners set legal_name = display_name, slug = lower(regexp_replace(display_name, '[^A-Za-z0-9]+', '-', 'g')) where legal_name is null;
alter table public.finance_partners alter column legal_name set not null, alter column slug set not null;
alter table public.finance_partners add constraint finance_partners_slug_key unique (slug),
  add constraint finance_partners_slug_check check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
alter table public.gold_leads alter column bank_id drop not null;

create trigger finance_partners_touch before update on public.finance_partners for each row execute function private.touch_updated_at();

-- the old "anyone can read banks" rule is replaced by staff/member access + finance_directory()
drop policy if exists "banks readable by everyone" on public.finance_partners;
drop policy if exists "owner inserts banks" on public.finance_partners;
drop policy if exists "owner updates banks" on public.finance_partners;
drop policy if exists "owner deletes banks" on public.finance_partners;

-- ---------------------------------------------------------------- partner child tables
create table public.finance_partner_products (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.finance_partners (id) on delete cascade,
  product_name text not null check (char_length(product_name) between 2 and 150),
  vehicle_category text not null check (vehicle_category in
    ('tractor', 'car', 'harvester', 'jcb', 'pickup', 'matador', 'commercial', 'two-wheeler', 'three-wheeler', 'gold', 'business', 'loan-against-vehicle', 'other')),
  new_or_used text not null default 'both' check (new_or_used in ('new', 'used', 'both', 'na')),
  product_description text,
  eligibility text,
  interest_rate_min numeric(5,2) check (interest_rate_min between 0 and 60),
  interest_rate_max numeric(5,2) check (interest_rate_max between 0 and 60),
  interest_rate_type text check (interest_rate_type in ('fixed', 'floating', 'reducing', 'flat', 'varies')),
  loan_amount_min numeric(14,2) check (loan_amount_min >= 0),
  loan_amount_max numeric(14,2) check (loan_amount_max >= 0),
  max_funding_pct numeric(5,2) check (max_funding_pct > 0 and max_funding_pct <= 100),
  min_tenure_months int check (min_tenure_months between 1 and 600),
  maximum_tenure_months int check (maximum_tenure_months between 1 and 600),
  processing_fee_pct numeric(5,2) check (processing_fee_pct between 0 and 100),
  processing_fee_amount numeric(12,2) check (processing_fee_amount >= 0),
  documentation_charges numeric(12,2) check (documentation_charges >= 0),
  foreclosure_terms text,
  other_charges text,
  official_product_url text check (official_product_url is null or official_product_url ~ '^https://[^\s]+$'),
  source_note text,
  official_status text not null default 'pending' check (official_status in ('pending', 'verified', 'not_offered')),
  lovewanshi_status text not null default 'pending' check (lovewanshi_status in ('pending', 'confirmed', 'not_available')),
  public_visible boolean not null default true,
  last_verified_at date,
  verified_by text,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (interest_rate_max is null or interest_rate_min is null or interest_rate_max >= interest_rate_min),
  check (loan_amount_max is null or loan_amount_min is null or loan_amount_max >= loan_amount_min),
  check (maximum_tenure_months is null or min_tenure_months is null or maximum_tenure_months >= min_tenure_months),
  -- a product can only be shown as verified when the official source and date are recorded
  check (official_status <> 'verified' or (official_product_url is not null and last_verified_at is not null))
);
create index finance_partner_products_partner_idx on public.finance_partner_products (partner_id, sort);
create trigger finance_partner_products_touch before update on public.finance_partner_products for each row execute function private.touch_updated_at();

create table public.finance_partner_vehicle_categories (
  partner_id uuid not null references public.finance_partners (id) on delete cascade,
  vehicle_category text not null check (vehicle_category in ('tractor', 'car', 'harvester', 'jcb', 'pickup', 'matador', 'commercial')),
  advertised boolean not null default false,      -- the lender officially advertises finance for it
  owner_confirmed boolean not null default false, -- available through LOVEWANSHI's arrangement
  enabled boolean not null default false,          -- shown on vehicle pages
  notes text,
  confirmed_at timestamptz,
  confirmed_by text,
  updated_at timestamptz not null default now(),
  primary key (partner_id, vehicle_category),
  check (not enabled or owner_confirmed)
);

create table public.finance_partner_documents (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.finance_partners (id) on delete cascade,
  product_id uuid references public.finance_partner_products (id) on delete cascade,
  document_name text not null check (char_length(document_name) between 2 and 150),
  notes text,
  official_verified boolean not null default false,
  sort int not null default 0,
  created_at timestamptz not null default now()
);
create index finance_partner_documents_partner_idx on public.finance_partner_documents (partner_id);

create table public.finance_partner_verifications (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.finance_partners (id) on delete cascade,
  from_status text,
  to_status text not null,
  note text,
  evidence_url text,
  actor text,
  created_at timestamptz not null default now()
);
create index finance_partner_verifications_partner_idx on public.finance_partner_verifications (partner_id, created_at);

create table public.finance_partner_contacts (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.finance_partners (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 100),
  designation text,
  branch text,
  phone text check (phone is null or phone ~ '^[0-9+ -]{8,16}$'),
  email text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  is_primary boolean not null default false,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index finance_partner_contacts_partner_idx on public.finance_partner_contacts (partner_id);
create trigger finance_partner_contacts_touch before update on public.finance_partner_contacts for each row execute function private.touch_updated_at();

create table public.finance_partner_members (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.finance_partners (id) on delete cascade,
  profile_id uuid not null unique references public.profiles (id) on delete cascade,
  member_role text not null default 'partner_staff' check (member_role in ('partner_admin', 'partner_staff')),
  active boolean not null default true,
  added_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index finance_partner_members_partner_idx on public.finance_partner_members (partner_id);
create trigger finance_partner_members_touch before update on public.finance_partner_members for each row execute function private.touch_updated_at();

create table public.finance_partner_member_requests (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.finance_partners (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 100),
  email text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  member_role text not null default 'partner_staff' check (member_role in ('partner_admin', 'partner_staff')),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  requested_by text,
  decided_by text,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- access helpers
-- a bank user's organisation, only while their membership is active
create or replace function private.my_bank_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select p.bank_id from public.profiles p
  join public.finance_partner_members m on m.profile_id = p.id and m.partner_id = p.bank_id and m.active
  where p.id = (select auth.uid()) and p.role = 'bank'
$$;
create or replace function private.my_partner_id() returns uuid
language sql stable security definer set search_path = '' as $$ select private.my_bank_id() $$;
create or replace function private.is_partner_admin(p_partner uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.finance_partner_members m join public.profiles p on p.id = m.profile_id
                 where m.profile_id = (select auth.uid()) and m.partner_id = p_partner and m.active and m.member_role = 'partner_admin' and p.role = 'bank')
$$;

alter table public.finance_partners enable row level security;
alter table public.finance_partner_products enable row level security;
alter table public.finance_partner_vehicle_categories enable row level security;
alter table public.finance_partner_documents enable row level security;
alter table public.finance_partner_verifications enable row level security;
alter table public.finance_partner_contacts enable row level security;
alter table public.finance_partner_members enable row level security;
alter table public.finance_partner_member_requests enable row level security;

-- staff read every partner record; a partner's own members read their own; the owner writes
create policy "staff or own members read" on public.finance_partners for select to authenticated using ((select private.is_staff()) or id = (select private.my_partner_id()));
create policy "owner inserts partners" on public.finance_partners for insert to authenticated with check ((select private.is_owner()));
create policy "owner updates partners" on public.finance_partners for update to authenticated using ((select private.is_owner())) with check ((select private.is_owner()));
create policy "owner deletes partners" on public.finance_partners for delete to authenticated using ((select private.is_owner()));
do $$ declare t text; begin
  foreach t in array array['finance_partner_products', 'finance_partner_vehicle_categories', 'finance_partner_documents', 'finance_partner_contacts'] loop
    execute format('create policy "staff or own members read" on public.%I for select to authenticated using ((select private.is_staff()) or partner_id = (select private.my_partner_id()))', t);
    execute format('create policy "owner inserts" on public.%I for insert to authenticated with check ((select private.is_owner()))', t);
    execute format('create policy "owner updates" on public.%I for update to authenticated using ((select private.is_owner())) with check ((select private.is_owner()))', t);
    execute format('create policy "owner deletes" on public.%I for delete to authenticated using ((select private.is_owner()))', t);
  end loop;
end $$;
-- a partner's admin keeps its own contact list
create policy "partner admin manages own contacts" on public.finance_partner_contacts for all to authenticated
  using ((select private.is_partner_admin(partner_id))) with check ((select private.is_partner_admin(partner_id)));
create policy "owner reads verification log" on public.finance_partner_verifications for select to authenticated using ((select private.is_staff()));
create policy "members visible to owner and own org" on public.finance_partner_members for select to authenticated
  using ((select private.is_owner()) or partner_id = (select private.my_partner_id()));
create policy "member requests visible to owner and own org" on public.finance_partner_member_requests for select to authenticated
  using ((select private.is_owner()) or partner_id = (select private.my_partner_id()));

-- verification workflow: one step forward at a time (or back to any earlier step), always logged
create or replace function public.set_partner_verification(p_partner uuid, p_status text, p_note text default null, p_evidence_url text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  p public.finance_partners;
  steps constant text[] := array['unverified', 'information_pending', 'official_verified', 'partnership_confirmed', 'published'];
  v_from int; v_to int;
begin
  if not private.is_owner() then raise exception 'Only the owner can change verification' using errcode = '42501'; end if;
  select * into p from public.finance_partners where id = p_partner for update;
  if not found then raise exception 'Partner not found' using errcode = '22023'; end if;
  v_from := array_position(steps, p.verification_status); v_to := array_position(steps, p_status);
  if v_to is null then raise exception 'Unknown verification status' using errcode = '22023'; end if;
  if v_to > v_from + 1 then raise exception 'Move one step at a time: % comes next', steps[v_from + 1] using errcode = '22023'; end if;
  if v_to >= 3 and (not p.identity_confirmed or p.official_website is null or p.company_type = 'unverified') then
    raise exception 'Confirm the legal entity, company type and official website first' using errcode = '22023';
  end if;
  if v_to >= 3 and nullif(trim(coalesce(p_note, '')), '') is null and v_to > v_from then
    raise exception 'Add a note saying how the information was verified' using errcode = '22023';
  end if;
  if v_to = 5 and p.partnership_status <> 'confirmed' then raise exception 'Confirm the partnership before publishing' using errcode = '22023'; end if;
  perform set_config('lw.system', 'on', true);
  update public.finance_partners set verification_status = p_status,
    partnership_status = case when v_to = 4 and p.partnership_status = 'not_confirmed' then 'confirmed' when v_to < 4 and p.partnership_status = 'confirmed' then 'not_confirmed' else partnership_status end,
    last_verified_at = case when v_to >= 3 and v_to > v_from then current_date else last_verified_at end
  where id = p_partner;
  insert into public.finance_partner_verifications (partner_id, from_status, to_status, note, evidence_url, actor)
  values (p_partner, p.verification_status, p_status, nullif(trim(coalesce(p_note, '')), ''), nullif(trim(coalesce(p_evidence_url, '')), ''), private.actor_name());
end $$;

-- verification fields only change through the function above
create or replace function private.guard_finance_partner()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if current_setting('lw.system', true) = 'on' or (select auth.uid()) is null then return new; end if;
  if tg_op = 'INSERT' then
    new.verification_status := 'unverified'; new.partnership_status := 'not_confirmed'; new.last_verified_at := null;
  else
    new.verification_status := old.verification_status; new.partnership_status := old.partnership_status; new.last_verified_at := old.last_verified_at;
  end if;
  return new;
end $$;
create trigger finance_partners_guard before insert or update on public.finance_partners for each row execute function private.guard_finance_partner();

-- ---------------------------------------------------------------- enquiries
create type public.finance_enquiry_status as enum
  ('new', 'under-review', 'assigned', 'contacted', 'documents-pending', 'submitted-to-lender', 'lender-review', 'approved', 'rejected', 'disbursed', 'closed');

create table public.finance_enquiries (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default private.random_ref('FE'),
  customer_id uuid not null references public.customers (id) on delete cascade,
  profile_id uuid references public.profiles (id) on delete set null,
  employee_id uuid references public.employees (id) on delete set null,
  name text not null,
  phone text not null check (phone ~ '^[6-9][0-9]{9}$'),
  email text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  city text not null check (char_length(city) between 2 and 80),
  state text not null check (char_length(state) between 2 and 60),
  vehicle_category text not null check (vehicle_category in ('tractor', 'car', 'harvester', 'jcb', 'pickup', 'matador', 'commercial')),
  vehicle_condition text not null check (vehicle_condition in ('new', 'used')),
  vehicle_id uuid references public.vehicles (id) on delete set null,
  vehicle_description text not null check (char_length(vehicle_description) between 2 and 200),
  vehicle_price numeric(14,2) not null check (vehicle_price > 0 and vehicle_price <= 1000000000),
  loan_amount numeric(14,2) not null check (loan_amount > 0),
  recommend_partners boolean not null default false,
  employment_type text not null check (employment_type in ('farmer', 'salaried', 'self-employed', 'business', 'transporter', 'contractor', 'other')),
  requirements text check (char_length(requirements) <= 2000),
  consent boolean not null check (consent),
  consent_text text not null,
  consent_at timestamptz not null default now(),
  source text not null default 'website',
  status public.finance_enquiry_status not null default 'new',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (loan_amount <= vehicle_price)
);
create index finance_enquiries_status_idx on public.finance_enquiries (status, created_at desc);
create index finance_enquiries_employee_idx on public.finance_enquiries (employee_id);
create index finance_enquiries_customer_idx on public.finance_enquiries (customer_id);
create trigger finance_enquiries_touch before update on public.finance_enquiries for each row execute function private.touch_updated_at();

create table public.finance_enquiry_preferences (
  enquiry_id uuid not null references public.finance_enquiries (id) on delete cascade,
  partner_id uuid not null references public.finance_partners (id) on delete cascade,
  primary key (enquiry_id, partner_id)
);

create table public.finance_enquiry_assignments (
  id uuid primary key default gen_random_uuid(),
  enquiry_id uuid not null references public.finance_enquiries (id) on delete cascade,
  partner_id uuid not null references public.finance_partners (id) on delete restrict,
  active boolean not null default true,
  lender_reference text,
  note text,
  assigned_by text,
  assigned_at timestamptz not null default now(),
  withdrawn_at timestamptz,
  unique (enquiry_id, partner_id)
);
create index finance_enquiry_assignments_partner_idx on public.finance_enquiry_assignments (partner_id, active);

create table public.finance_enquiry_status_history (
  id uuid primary key default gen_random_uuid(),
  enquiry_id uuid not null references public.finance_enquiries (id) on delete cascade,
  from_status public.finance_enquiry_status,
  to_status public.finance_enquiry_status,
  note text,
  partner_id uuid references public.finance_partners (id) on delete set null,
  actor text,
  actor_role text,
  visible_to_customer boolean not null default true,
  created_at timestamptz not null default now()
);
create index finance_enquiry_status_history_enquiry_idx on public.finance_enquiry_status_history (enquiry_id, created_at);

create table public.finance_enquiry_documents (
  id uuid primary key default gen_random_uuid(),
  enquiry_id uuid not null references public.finance_enquiries (id) on delete cascade,
  label text not null check (char_length(label) between 2 and 120),
  note text,
  status text not null default 'requested' check (status in ('requested', 'uploaded', 'accepted', 'rejected')),
  storage_path text,
  file_name text,
  requested_by text,
  uploaded_at timestamptz,
  reviewed_by text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index finance_enquiry_documents_enquiry_idx on public.finance_enquiry_documents (enquiry_id);

create or replace function private.can_manage_finance_enquiry(p_enquiry uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.finance_enquiries e where e.id = p_enquiry
    and (private.is_owner() or private.can_see_employee(e.employee_id) or (e.employee_id is null and private.my_profile_role() = 'manager')))
$$;
create or replace function private.partner_assigned(p_enquiry uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.my_partner_id() is not null and exists (select 1 from public.finance_enquiry_assignments a
    where a.enquiry_id = p_enquiry and a.partner_id = private.my_partner_id() and a.active)
$$;
create or replace function private.can_view_finance_enquiry(p_enquiry uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.can_manage_finance_enquiry(p_enquiry) or private.partner_assigned(p_enquiry)
      or exists (select 1 from public.finance_enquiries e where e.id = p_enquiry and e.customer_id = private.my_customer_id())
$$;

alter table public.finance_enquiries enable row level security;
alter table public.finance_enquiry_preferences enable row level security;
alter table public.finance_enquiry_assignments enable row level security;
alter table public.finance_enquiry_status_history enable row level security;
alter table public.finance_enquiry_documents enable row level security;

create policy "enquiries in scope" on public.finance_enquiries for select to authenticated using ((select private.can_view_finance_enquiry(id)));
-- staff edit working fields; status changes go through set_finance_enquiry_status()
create policy "staff update enquiries in scope" on public.finance_enquiries for update to authenticated
  using ((select private.can_manage_finance_enquiry(id))) with check ((select private.is_staff()));
create policy "owner deletes enquiries" on public.finance_enquiries for delete to authenticated using ((select private.is_owner()));
create policy "preferences in scope" on public.finance_enquiry_preferences for select to authenticated using ((select private.can_view_finance_enquiry(enquiry_id)));
create policy "assignments in scope" on public.finance_enquiry_assignments for select to authenticated
  using ((select private.can_manage_finance_enquiry(enquiry_id)) or partner_id = (select private.my_partner_id()));
create policy "partner updates own assignment reference" on public.finance_enquiry_assignments for update to authenticated
  using (partner_id = (select private.my_partner_id()) and active) with check (partner_id = (select private.my_partner_id()));
create policy "history in scope" on public.finance_enquiry_status_history for select to authenticated
  using ((select private.can_manage_finance_enquiry(enquiry_id)) or (select private.partner_assigned(enquiry_id))
      or (visible_to_customer and exists (select 1 from public.finance_enquiries e where e.id = enquiry_id and e.customer_id = (select private.my_customer_id()))));
create policy "documents in scope" on public.finance_enquiry_documents for select to authenticated using ((select private.can_view_finance_enquiry(enquiry_id)));
create policy "staff or assigned partner request documents" on public.finance_enquiry_documents for insert to authenticated
  with check (status = 'requested' and storage_path is null and ((select private.can_manage_finance_enquiry(enquiry_id)) or (select private.partner_assigned(enquiry_id))));
create policy "staff or assigned partner review documents" on public.finance_enquiry_documents for update to authenticated
  using ((select private.can_manage_finance_enquiry(enquiry_id)) or (select private.partner_assigned(enquiry_id)))
  with check ((select private.can_manage_finance_enquiry(enquiry_id)) or (select private.partner_assigned(enquiry_id)));


-- partners may only record their own reference on an assignment; reviewers only change review fields on documents
create or replace function private.guard_finance_assignment()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or current_setting('lw.system', true) = 'on' or private.can_manage_finance_enquiry(old.enquiry_id) then return new; end if;
  if new.enquiry_id is distinct from old.enquiry_id or new.partner_id is distinct from old.partner_id or new.active is distinct from old.active
     or new.note is distinct from old.note or new.assigned_by is distinct from old.assigned_by or new.assigned_at is distinct from old.assigned_at or new.withdrawn_at is distinct from old.withdrawn_at then
    raise exception 'Only the lender reference can be changed';
  end if;
  return new;
end $$;
create trigger finance_enquiry_assignments_guard before update on public.finance_enquiry_assignments for each row execute function private.guard_finance_assignment();

create or replace function private.guard_finance_document()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or current_setting('lw.system', true) = 'on' then return new; end if;
  if new.enquiry_id is distinct from old.enquiry_id or new.storage_path is distinct from old.storage_path or new.file_name is distinct from old.file_name
     or new.uploaded_at is distinct from old.uploaded_at or new.label is distinct from old.label then
    raise exception 'Only the review status and note can be changed';
  end if;
  if new.status not in ('accepted', 'rejected', 'requested') or (new.status in ('accepted', 'rejected') and old.storage_path is null) then
    raise exception 'Review a document only after it is uploaded';
  end if;
  new.reviewed_by := private.actor_name(); new.reviewed_at := now();
  return new;
end $$;
create trigger finance_enquiry_documents_guard before update on public.finance_enquiry_documents for each row execute function private.guard_finance_document();

-- only owner/managers reassign the employee; customer identity never changes; status only via the function
create or replace function private.guard_finance_enquiry()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or current_setting('lw.system', true) = 'on' then return new; end if;
  if new.status is distinct from old.status then raise exception 'Use the status workflow to change the status'; end if;
  if new.customer_id is distinct from old.customer_id or new.phone is distinct from old.phone or new.ref is distinct from old.ref
     or new.consent is distinct from old.consent or new.consent_at is distinct from old.consent_at or new.consent_text is distinct from old.consent_text
     or new.profile_id is distinct from old.profile_id then
    raise exception 'These details cannot be changed';
  end if;
  if new.employee_id is distinct from old.employee_id and not private.is_owner() then
    if private.my_profile_role() <> 'manager' then raise exception 'Only the owner or a manager can assign enquiries'; end if;
    if new.employee_id is not null and not private.can_see_employee(new.employee_id) then raise exception 'You can only assign to your own team'; end if;
  end if;
  return new;
end $$;
create trigger finance_enquiries_guard before update on public.finance_enquiries for each row execute function private.guard_finance_enquiry();

/** Public finance enquiry. Returns the enquiry number. */
create or replace function public.submit_finance_enquiry(p jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_cust public.customers;
  v_partners uuid[] := '{}';
  v_price numeric; v_loan numeric;
  v_recommend boolean := coalesce((p->>'recommend_partners')::boolean, false);
  v_id uuid; v_ref text; v_emp uuid; v_auto boolean;
  v_vehicle uuid;
  pid uuid;
begin
  if coalesce((p->>'consent')::boolean, false) is not true then raise exception 'Please agree to be contacted so we can help with your enquiry' using errcode = '22023'; end if;
  if (p->>'vehicle_category') not in ('tractor', 'car', 'harvester', 'jcb', 'pickup', 'matador', 'commercial') then raise exception 'Choose a vehicle category' using errcode = '22023'; end if;
  if (p->>'vehicle_condition') not in ('new', 'used') then raise exception 'Choose new or used' using errcode = '22023'; end if;
  if (p->>'employment_type') not in ('farmer', 'salaried', 'self-employed', 'business', 'transporter', 'contractor', 'other') then raise exception 'Choose your employment or business type' using errcode = '22023'; end if;
  if char_length(trim(coalesce(p->>'city', ''))) < 2 then raise exception 'Enter your city' using errcode = '22023'; end if;
  if char_length(trim(coalesce(p->>'state', ''))) < 2 then raise exception 'Enter your state' using errcode = '22023'; end if;
  if char_length(trim(coalesce(p->>'vehicle_description', ''))) < 2 then raise exception 'Enter the vehicle brand and model' using errcode = '22023'; end if;
  if nullif(p->>'email', '') is not null and (p->>'email') !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Enter a valid email or leave it empty' using errcode = '22023'; end if;
  begin v_price := (p->>'vehicle_price')::numeric; v_loan := (p->>'loan_amount')::numeric; exception when others then v_price := null; end;
  if v_price is null or v_price <= 0 or v_price > 1000000000 then raise exception 'Enter the estimated vehicle price' using errcode = '22023'; end if;
  if v_loan is null or v_loan <= 0 then raise exception 'Enter the finance amount you need' using errcode = '22023'; end if;
  if v_loan > v_price then raise exception 'Finance amount cannot be more than the vehicle price' using errcode = '22023'; end if;
  if jsonb_typeof(p->'partner_ids') = 'array' then
    for pid in select (x)::uuid from jsonb_array_elements_text(p->'partner_ids') x loop
      if not exists (select 1 from public.finance_partners f where f.id = pid and f.public_visibility) then raise exception 'Choose partners from the list' using errcode = '22023'; end if;
      v_partners := array_append(v_partners, pid);
    end loop;
  end if;
  if cardinality(v_partners) > 13 then raise exception 'Too many partners selected' using errcode = '22023'; end if;
  if cardinality(v_partners) = 0 and not v_recommend then raise exception 'Choose a finance company or let us recommend one' using errcode = '22023'; end if;
  if nullif(p->>'vehicle_id', '') is not null then select id into v_vehicle from public.vehicles where id = (p->>'vehicle_id')::uuid; end if;

  v_cust := private.ensure_customer(p->>'name', p->>'phone', p->>'city', p->>'vehicle_category');
  select coalesce(auto_assign, true) into v_auto from public.settings where id;
  v_emp := case when coalesce(v_auto, true) then v_cust.employee_id end;

  insert into public.finance_enquiries (customer_id, profile_id, employee_id, name, phone, email, city, state, vehicle_category, vehicle_condition, vehicle_id, vehicle_description,
    vehicle_price, loan_amount, recommend_partners, employment_type, requirements, consent, consent_text)
  values (v_cust.id, case when private.my_customer_id() is not null then (select auth.uid()) end, v_emp,
    case when private.my_customer_id() is not null then v_cust.name else left(trim(p->>'name'), 80) end, v_cust.phone,
    nullif(lower(trim(p->>'email')), ''), left(trim(p->>'city'), 80), left(trim(p->>'state'), 60), p->>'vehicle_category', p->>'vehicle_condition', v_vehicle,
    left(trim(p->>'vehicle_description'), 200), v_price, v_loan, v_recommend or cardinality(v_partners) = 0, p->>'employment_type',
    nullif(left(trim(coalesce(p->>'requirements', '')), 2000), ''), true,
    'I agree to be contacted by LOVEWANSHI ENTERPRISES AND AUTO DEALER and the finance partners I selected about this enquiry by call, SMS or WhatsApp.')
  returning id, ref into v_id, v_ref;
  insert into public.finance_enquiry_preferences (enquiry_id, partner_id) select v_id, x from unnest(v_partners) x on conflict do nothing;
  insert into public.finance_enquiry_status_history (enquiry_id, to_status, note, actor, actor_role) values (v_id, 'new', 'Enquiry received', 'Website', 'customer');
  if v_cust.email is null and nullif(p->>'email', '') is not null then update public.customers set email = lower(trim(p->>'email')) where id = v_cust.id; end if;

  perform private.notify('owner', null, 'New finance enquiry', v_ref || ' · ' || v_cust.name || ' · ' || (p->>'vehicle_description'), 'finance', '/app/owner/finance/enquiries/' || v_id);
  if v_emp is not null then
    perform private.notify('employee', v_emp, 'New finance enquiry', v_ref || ' · ' || v_cust.name, 'finance', '/app/employee/finance-leads/' || v_id);
  end if;
  perform private.log('submitted finance enquiry', v_ref || ' (' || v_cust.name || ')');
  return v_ref;
end $$;

/** Staff assign an enquiry to a finance partner (notifies that partner's portal). */
create or replace function public.assign_finance_enquiry(p_enquiry uuid, p_partner uuid, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare e public.finance_enquiries; f public.finance_partners;
begin
  if not private.can_manage_finance_enquiry(p_enquiry) then raise exception 'You cannot assign this enquiry' using errcode = '42501'; end if;
  select * into e from public.finance_enquiries where id = p_enquiry for update;
  select * into f from public.finance_partners where id = p_partner;
  if not found then raise exception 'Choose a finance partner' using errcode = '22023'; end if;
  insert into public.finance_enquiry_assignments (enquiry_id, partner_id, note, assigned_by)
  values (p_enquiry, p_partner, nullif(trim(coalesce(p_note, '')), ''), private.actor_name())
  on conflict (enquiry_id, partner_id) do update set active = true, withdrawn_at = null, note = excluded.note, assigned_by = excluded.assigned_by, assigned_at = now();
  perform set_config('lw.system', 'on', true);
  if e.status in ('new', 'under-review') then update public.finance_enquiries set status = 'assigned' where id = p_enquiry; end if;
  perform set_config('lw.system', 'off', true);
  insert into public.finance_enquiry_status_history (enquiry_id, from_status, to_status, note, partner_id, actor, actor_role, visible_to_customer)
  values (p_enquiry, e.status, case when e.status in ('new', 'under-review') then 'assigned'::public.finance_enquiry_status else e.status end,
          'Shared with ' || f.display_name || coalesce(' — ' || nullif(trim(p_note), ''), ''), p_partner, private.actor_name(), private.my_profile_role()::text, true);
  perform private.notify('bank', p_partner, 'New finance enquiry assigned', e.ref || ' · ' || e.vehicle_description || ' · ₹' || to_char(e.loan_amount, 'FM99,99,99,99,999'), 'finance', '/app/bank/enquiries/' || e.id);
end $$;

create or replace function public.withdraw_finance_assignment(p_enquiry uuid, p_partner uuid, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare f public.finance_partners;
begin
  if not private.can_manage_finance_enquiry(p_enquiry) then raise exception 'Not allowed' using errcode = '42501'; end if;
  select * into f from public.finance_partners where id = p_partner;
  update public.finance_enquiry_assignments set active = false, withdrawn_at = now() where enquiry_id = p_enquiry and partner_id = p_partner and active;
  if not found then raise exception 'This partner is not assigned' using errcode = '22023'; end if;
  insert into public.finance_enquiry_status_history (enquiry_id, note, partner_id, actor, actor_role, visible_to_customer)
  values (p_enquiry, 'Withdrawn from ' || f.display_name || coalesce(' — ' || nullif(trim(p_note), ''), ''), p_partner, private.actor_name(), private.my_profile_role()::text, false);
end $$;

/**
 * Every status change goes through here and is recorded.
 * Lender outcomes need an active assignment; disbursal needs a prior approval;
 * a finance partner can only set lender-side statuses on enquiries assigned to it.
 */
create or replace function public.set_finance_enquiry_status(p_enquiry uuid, p_status public.finance_enquiry_status, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  e public.finance_enquiries;
  v_staff boolean := private.can_manage_finance_enquiry(p_enquiry);
  v_partner boolean := private.partner_assigned(p_enquiry);
  v_role text := coalesce(private.my_profile_role()::text, 'system');
begin
  if not (v_staff or v_partner) then raise exception 'This enquiry is not assigned to you' using errcode = '42501'; end if;
  select * into e from public.finance_enquiries where id = p_enquiry for update;
  if e.status = p_status then return; end if;
  if not v_staff and p_status not in ('documents-pending', 'lender-review', 'approved', 'rejected', 'disbursed') then
    raise exception 'Finance partners can set: documents pending, under lender review, approved, rejected or disbursed' using errcode = '42501';
  end if;
  if p_status in ('submitted-to-lender', 'lender-review', 'approved', 'rejected', 'disbursed')
     and not exists (select 1 from public.finance_enquiry_assignments a where a.enquiry_id = p_enquiry and a.active) then
    raise exception 'Assign the enquiry to a finance partner first' using errcode = '22023';
  end if;
  if p_status = 'disbursed' and e.status <> 'approved' then raise exception 'Only an approved enquiry can be marked disbursed' using errcode = '22023'; end if;
  if p_status in ('approved', 'rejected') and nullif(trim(coalesce(p_note, '')), '') is null then
    raise exception 'Add a note with the lender''s decision details' using errcode = '22023';
  end if;
  perform set_config('lw.system', 'on', true);
  update public.finance_enquiries set status = p_status where id = p_enquiry;
  perform set_config('lw.system', 'off', true);
  insert into public.finance_enquiry_status_history (enquiry_id, from_status, to_status, note, partner_id, actor, actor_role)
  values (p_enquiry, e.status, p_status, nullif(left(trim(coalesce(p_note, '')), 1000), ''), case when v_partner and not v_staff then private.my_partner_id() end, private.actor_name(), v_role);
  perform private.notify('customer', e.customer_id, 'Finance enquiry update', e.ref || ' is now ' || replace(p_status::text, '-', ' ') || '.', 'finance', '/app/customer/finance');
  if v_partner and not v_staff then
    perform private.notify('owner', null, 'Lender updated an enquiry', e.ref || ' → ' || replace(p_status::text, '-', ' '), 'finance', '/app/owner/finance/enquiries/' || e.id);
    if e.employee_id is not null then perform private.notify('employee', e.employee_id, 'Lender updated an enquiry', e.ref || ' → ' || replace(p_status::text, '-', ' '), 'finance', '/app/employee/finance-leads/' || e.id); end if;
  end if;
end $$;

create or replace function public.add_finance_enquiry_note(p_enquiry uuid, p_note text, p_visible boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not (private.can_manage_finance_enquiry(p_enquiry) or private.partner_assigned(p_enquiry)) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if char_length(trim(coalesce(p_note, ''))) < 2 then raise exception 'Write a note' using errcode = '22023'; end if;
  insert into public.finance_enquiry_status_history (enquiry_id, note, partner_id, actor, actor_role, visible_to_customer)
  values (p_enquiry, left(trim(p_note), 1000), private.my_partner_id(), private.actor_name(), private.my_profile_role()::text, coalesce(p_visible, false));
end $$;

/** The customer attaches an uploaded file to a requested document. */
create or replace function public.attach_finance_document(p_document uuid, p_path text, p_file_name text)
returns void language plpgsql security definer set search_path = '' as $$
declare d public.finance_enquiry_documents; e public.finance_enquiries;
begin
  select * into d from public.finance_enquiry_documents where id = p_document;
  if not found then raise exception 'Document request not found' using errcode = '22023'; end if;
  select * into e from public.finance_enquiries where id = d.enquiry_id;
  if not (e.customer_id = private.my_customer_id() or private.can_manage_finance_enquiry(e.id)) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if d.status not in ('requested', 'rejected') then raise exception 'This document has already been received' using errcode = '22023'; end if;
  if p_path !~ ('^' || e.id::text || '/' || d.id::text || '/[A-Za-z0-9._-]{1,100}$') then raise exception 'Upload path is not valid' using errcode = '22023'; end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'finance-documents' and o.name = p_path) then raise exception 'Upload the file first' using errcode = '22023'; end if;
  perform set_config('lw.system', 'on', true);
  update public.finance_enquiry_documents set status = 'uploaded', storage_path = p_path, file_name = left(p_file_name, 150), uploaded_at = now() where id = d.id;
  perform set_config('lw.system', 'off', true);
  perform private.notify('owner', null, 'Document uploaded', e.ref || ' · ' || d.label, 'document', '/app/owner/finance/enquiries/' || e.id);
end $$;

-- old website form → new enquiry (kept so nothing that still calls it breaks)
create or replace function public.submit_finance_application(p_name text, p_phone text, p_vehicle_category public.vehicle_category, p_vehicle_name text, p_vehicle_price integer,
  p_loan_amount integer, p_bank_id uuid, p_employment text, p_location text default null, p_info text default null)
returns text language sql security definer set search_path = '' as $$
  select public.submit_finance_enquiry(jsonb_build_object('name', p_name, 'phone', p_phone, 'city', coalesce(nullif(p_location, ''), 'Bawdikheda'), 'state', 'Madhya Pradesh',
    'vehicle_category', p_vehicle_category::text, 'vehicle_condition', 'new', 'vehicle_description', p_vehicle_name, 'vehicle_price', p_vehicle_price, 'loan_amount', p_loan_amount,
    'partner_ids', case when p_bank_id is not null and exists (select 1 from public.finance_partners f where f.id = p_bank_id and f.public_visibility) then jsonb_build_array(p_bank_id) else '[]'::jsonb end,
    'recommend_partners', true, 'employment_type', 'other', 'requirements', nullif(concat_ws(' · ', nullif(p_employment, ''), nullif(p_info, '')), ''), 'consent', true))
$$;

-- gold loan: a partner is optional ("let LOVEWANSHI recommend")
create or replace function public.submit_gold_lead(p_name text, p_phone text, p_gold_grams numeric, p_loan_amount integer, p_bank_id uuid, p_location text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare v_cust public.customers; v_ref text;
begin
  if coalesce(p_gold_grams, 0) <= 0 or coalesce(p_loan_amount, 0) <= 0 then raise exception 'Enter gold quantity and loan amount' using errcode = '22023'; end if;
  if p_bank_id is not null and not exists (select 1 from public.finance_partners where id = p_bank_id and public_visibility) then
    raise exception 'Choose a listed partner, or let us recommend one' using errcode = '22023';
  end if;
  v_cust := private.ensure_customer(p_name, p_phone, p_location, 'gold');
  insert into public.gold_leads (customer_id, employee_id, bank_id, gold_grams, loan_amount, location)
  values (v_cust.id, v_cust.employee_id, p_bank_id, p_gold_grams, p_loan_amount, coalesce(nullif(p_location, ''), v_cust.location))
  returning ref into v_ref;
  perform private.notify('owner', null, 'New gold loan lead', v_ref || ' · ' || v_cust.name || ' · ' || p_gold_grams || ' g', 'finance', '/app/owner/gold');
  perform private.log('submitted gold loan enquiry', v_ref || ' (' || v_cust.name || ')');
  return v_ref;
end $$;

-- ---------------------------------------------------------------- partner members (bank employee access)
create or replace function public.link_partner_member(p_partner uuid, p_email text, p_role text default 'partner_staff')
returns void language plpgsql security definer set search_path = '' as $$
declare pr public.profiles;
begin
  if not private.is_owner() then raise exception 'Only the owner links bank staff accounts' using errcode = '42501'; end if;
  if p_role not in ('partner_admin', 'partner_staff') then raise exception 'Unknown role' using errcode = '22023'; end if;
  if not exists (select 1 from public.finance_partners where id = p_partner) then raise exception 'Partner not found' using errcode = '22023'; end if;
  select * into pr from public.profiles where lower(email) = lower(trim(p_email));
  if not found then raise exception 'No account with that email. Ask them to sign up on the website first.' using errcode = '22023'; end if;
  if pr.role in ('owner', 'manager', 'employee') then raise exception 'That account belongs to LOVEWANSHI staff' using errcode = '22023'; end if;
  if pr.role = 'bank' and pr.bank_id is not null and pr.bank_id <> p_partner and exists (select 1 from public.finance_partner_members m where m.profile_id = pr.id and m.active) then
    raise exception 'That account is already active for another partner' using errcode = '22023';
  end if;
  perform set_config('lw.system', 'on', true);
  update public.profiles set role = 'bank', bank_id = p_partner, customer_id = null where id = pr.id;
  perform set_config('lw.system', 'off', true);
  insert into public.finance_partner_members (partner_id, profile_id, member_role, active, added_by)
  values (p_partner, pr.id, p_role, true, private.actor_name())
  on conflict (profile_id) do update set partner_id = excluded.partner_id, member_role = excluded.member_role, active = true, added_by = excluded.added_by;
  update public.finance_partner_member_requests set status = 'approved', decided_by = private.actor_name(), decided_at = now()
  where partner_id = p_partner and lower(email) = lower(trim(p_email)) and status = 'pending';
end $$;

create or replace function public.set_partner_member(p_member uuid, p_role text, p_active boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare m public.finance_partner_members;
begin
  select * into m from public.finance_partner_members where id = p_member;
  if not found then raise exception 'Member not found' using errcode = '22023'; end if;
  if not (private.is_owner() or private.is_partner_admin(m.partner_id)) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if p_role not in ('partner_admin', 'partner_staff') then raise exception 'Unknown role' using errcode = '22023'; end if;
  if (not p_active or p_role <> 'partner_admin') and m.member_role = 'partner_admin' and m.active
     and (select count(*) from public.finance_partner_members x where x.partner_id = m.partner_id and x.member_role = 'partner_admin' and x.active) = 1 and not private.is_owner() then
    raise exception 'Keep at least one active partner admin' using errcode = '22023';
  end if;
  update public.finance_partner_members set member_role = p_role, active = p_active where id = p_member;
end $$;

create or replace function public.request_partner_member(p_name text, p_email text, p_role text default 'partner_staff')
returns void language plpgsql security definer set search_path = '' as $$
declare v_partner uuid := private.my_partner_id();
begin
  if v_partner is null or not private.is_partner_admin(v_partner) then raise exception 'Only a partner admin can request staff access' using errcode = '42501'; end if;
  insert into public.finance_partner_member_requests (partner_id, name, email, member_role, requested_by) values (v_partner, trim(p_name), lower(trim(p_email)), p_role, private.actor_name());
  perform private.notify('owner', null, 'Bank staff access requested', trim(p_name) || ' (' || lower(trim(p_email)) || ')', 'alert', '/app/owner/banks');
end $$;

create or replace function public.decline_partner_member_request(p_request uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_owner() then raise exception 'Not allowed' using errcode = '42501'; end if;
  update public.finance_partner_member_requests set status = 'rejected', decided_by = private.actor_name(), decided_at = now() where id = p_request and status = 'pending';
end $$;

-- ---------------------------------------------------------------- RC limit management (private)
create table public.rc_accounts (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.finance_partners (id) on delete restrict,
  account_name text not null check (char_length(account_name) between 2 and 120),
  account_number_last4 text check (account_number_last4 ~ '^[0-9]{4}$'),
  sanctioned_limit numeric(14,2) not null check (sanctioned_limit >= 0),
  valid_from date,
  valid_to date,
  status text not null default 'active' check (status in ('active', 'suspended', 'closed')),
  notes text,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (valid_to is null or valid_from is null or valid_to >= valid_from)
);
create index rc_accounts_partner_idx on public.rc_accounts (partner_id);
create trigger rc_accounts_touch before update on public.rc_accounts for each row execute function private.touch_updated_at();

create table public.rc_transactions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.rc_accounts (id) on delete restrict,
  kind text not null check (kind in ('drawdown', 'repayment')),
  parent_id uuid references public.rc_transactions (id) on delete restrict,
  amount numeric(14,2) not null check (amount > 0),
  reference text check (char_length(reference) <= 200),
  enquiry_id uuid references public.finance_enquiries (id) on delete set null,
  value_date date not null default current_date,
  due_date date,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  requested_by uuid,
  requested_by_name text,
  requested_side text not null check (requested_side in ('dealer', 'partner')),
  decided_by uuid,
  decided_by_name text,
  decided_at timestamptz,
  note text,
  created_at timestamptz not null default now(),
  check ((kind = 'repayment') = (parent_id is not null))
);
create index rc_transactions_account_idx on public.rc_transactions (account_id, created_at);

create table public.rc_settlement_requests (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.rc_accounts (id) on delete restrict,
  drawdown_id uuid not null references public.rc_transactions (id) on delete restrict,
  amount numeric(14,2) not null check (amount > 0),
  requested_side text not null check (requested_side in ('dealer', 'partner')),
  requested_by uuid,
  requested_by_name text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  decided_by uuid,
  decided_by_name text,
  decided_at timestamptz,
  note text,
  decision_note text,
  created_at timestamptz not null default now()
);
create index rc_settlement_requests_account_idx on public.rc_settlement_requests (account_id, status);

create table public.finance_audit_log (
  id bigint generated always as identity primary key,
  table_name text not null,
  row_id uuid,
  partner_id uuid,
  action text not null,
  actor uuid,
  actor_name text,
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz not null default now()
);
create index finance_audit_log_partner_idx on public.finance_audit_log (partner_id, created_at desc);

create or replace function private.finance_audit()
returns trigger language plpgsql security definer set search_path = '' as $$
declare r jsonb := to_jsonb(coalesce(new, old)); v_partner uuid;
begin
  v_partner := coalesce((r->>'partner_id')::uuid,
    case when tg_table_name = 'finance_partners' then (r->>'id')::uuid end,
    (select a.partner_id from public.rc_accounts a where a.id = (r->>'account_id')::uuid));
  insert into public.finance_audit_log (table_name, row_id, partner_id, action, actor, actor_name, old_data, new_data)
  values (tg_table_name, (r->>'id')::uuid, v_partner, lower(tg_op), (select auth.uid()), private.actor_name(),
          case when tg_op <> 'INSERT' then to_jsonb(old) end, case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return coalesce(new, old);
end $$;
do $$ declare t text; begin
  foreach t in array array['rc_accounts', 'rc_transactions', 'rc_settlement_requests', 'finance_partners', 'finance_partner_products', 'finance_partner_members'] loop
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function private.finance_audit()', t || '_audit', t);
  end loop;
end $$;

alter table public.rc_accounts enable row level security;
alter table public.rc_transactions enable row level security;
alter table public.rc_settlement_requests enable row level security;
alter table public.finance_audit_log enable row level security;
create policy "owner or own partner reads" on public.rc_accounts for select to authenticated using ((select private.is_owner()) or partner_id = (select private.my_partner_id()));
create policy "owner or own partner reads" on public.rc_transactions for select to authenticated
  using ((select private.is_owner()) or exists (select 1 from public.rc_accounts a where a.id = account_id and a.partner_id = (select private.my_partner_id())));
create policy "owner or own partner reads" on public.rc_settlement_requests for select to authenticated
  using ((select private.is_owner()) or exists (select 1 from public.rc_accounts a where a.id = account_id and a.partner_id = (select private.my_partner_id())));
create policy "owner or own partner reads" on public.finance_audit_log for select to authenticated
  using ((select private.is_owner()) or (partner_id = (select private.my_partner_id()) and table_name like 'rc_%'));

/** Who is acting on this RC account: 'dealer' (owner), 'partner' (that partner's member) or null. */
create or replace function private.rc_side(p_account uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case when private.is_owner() then 'dealer'
              when exists (select 1 from public.rc_accounts a where a.id = p_account and a.partner_id = private.my_partner_id()) then 'partner' end
$$;
create or replace function private.rc_utilized(p_account uuid) returns numeric
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(case when kind = 'drawdown' then amount else -amount end), 0) from public.rc_transactions where account_id = p_account and status = 'approved'
$$;
create or replace function private.rc_outstanding(p_drawdown uuid) returns numeric
language sql stable security definer set search_path = '' as $$
  select d.amount - coalesce((select sum(r.amount) from public.rc_transactions r where r.parent_id = d.id and r.status = 'approved'), 0)
  from public.rc_transactions d where d.id = p_drawdown and d.kind = 'drawdown' and d.status = 'approved'
$$;

/** Accounts with sanctioned / utilised / available limits and receivables, for the caller's scope. */
create or replace function public.rc_summary()
returns table (account_id uuid, partner_id uuid, partner_name text, account_name text, account_number_last4 text, status text, valid_from date, valid_to date,
  sanctioned_limit numeric, utilized numeric, available numeric, pending_drawdowns numeric, receivables numeric, overdue numeric, pending_settlements bigint)
language sql stable security definer set search_path = '' as $$
  select a.id, a.partner_id, p.display_name, a.account_name, a.account_number_last4, a.status, a.valid_from, a.valid_to, a.sanctioned_limit,
    private.rc_utilized(a.id), a.sanctioned_limit - private.rc_utilized(a.id),
    coalesce((select sum(t.amount) from public.rc_transactions t where t.account_id = a.id and t.kind = 'drawdown' and t.status = 'pending'), 0),
    private.rc_utilized(a.id),
    coalesce((select sum(private.rc_outstanding(t.id)) from public.rc_transactions t where t.account_id = a.id and t.kind = 'drawdown' and t.status = 'approved' and t.due_date < current_date), 0),
    (select count(*) from public.rc_settlement_requests s where s.account_id = a.id and s.status = 'pending')
  from public.rc_accounts a join public.finance_partners p on p.id = a.partner_id
  where private.is_owner() or a.partner_id = private.my_partner_id()
  order by p.display_name, a.account_name
$$;

create or replace function public.rc_save_account(p_id uuid, p_partner uuid, p_name text, p_last4 text, p_limit numeric, p_from date, p_to date, p_status text, p_notes text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_partner uuid;
begin
  v_partner := coalesce((select partner_id from public.rc_accounts where id = p_id), p_partner);
  if not (private.is_owner() or private.is_partner_admin(v_partner)) then raise exception 'Only the owner or the partner''s admin manages RC accounts' using errcode = '42501'; end if;
  if p_limit is null or p_limit < 0 then raise exception 'Enter the sanctioned limit' using errcode = '22023'; end if;
  if p_id is not null and p_limit < private.rc_utilized(p_id) then raise exception 'The limit cannot be lower than the amount already utilised' using errcode = '22023'; end if;
  if p_id is null then
    insert into public.rc_accounts (partner_id, account_name, account_number_last4, sanctioned_limit, valid_from, valid_to, status, notes, created_by)
    values (v_partner, trim(p_name), nullif(p_last4, ''), p_limit, p_from, p_to, coalesce(p_status, 'active'), nullif(trim(coalesce(p_notes, '')), ''), private.actor_name())
    returning id into v_id;
  else
    update public.rc_accounts set account_name = trim(p_name), account_number_last4 = nullif(p_last4, ''), sanctioned_limit = p_limit, valid_from = p_from, valid_to = p_to,
      status = coalesce(p_status, status), notes = case when p_notes is null then notes else nullif(trim(p_notes), '') end where id = p_id returning id into v_id;
  end if;
  perform private.notify('bank', v_partner, 'RC account updated', trim(p_name) || ' · limit ₹' || to_char(p_limit, 'FM99,99,99,99,999'), 'finance', '/app/bank/rc');
  return v_id;
end $$;

create or replace function public.rc_request_drawdown(p_account uuid, p_amount numeric, p_reference text, p_due date default null, p_enquiry uuid default null, p_note text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare a public.rc_accounts; v_id uuid;
begin
  if private.rc_side(p_account) is distinct from 'dealer' then raise exception 'Only LOVEWANSHI requests drawdowns' using errcode = '42501'; end if;
  select * into a from public.rc_accounts where id = p_account;
  if a.status <> 'active' then raise exception 'This RC account is not active' using errcode = '22023'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Enter a positive amount' using errcode = '22023'; end if;
  if p_amount > a.sanctioned_limit - private.rc_utilized(p_account)
       - coalesce((select sum(t.amount) from public.rc_transactions t where t.account_id = p_account and t.kind = 'drawdown' and t.status = 'pending'), 0) then
    raise exception 'Amount is more than the available limit (after pending requests)' using errcode = '22023';
  end if;
  insert into public.rc_transactions (account_id, kind, amount, reference, enquiry_id, due_date, requested_by, requested_by_name, requested_side, note)
  values (p_account, 'drawdown', p_amount, nullif(trim(coalesce(p_reference, '')), ''), p_enquiry, p_due, (select auth.uid()), private.actor_name(), 'dealer', nullif(trim(coalesce(p_note, '')), ''))
  returning id into v_id;
  perform private.notify('bank', a.partner_id, 'Drawdown awaiting approval', a.account_name || ' · ₹' || to_char(p_amount, 'FM99,99,99,99,999'), 'finance', '/app/bank/rc');
  return v_id;
end $$;

/** The partner's admin approves or rejects a drawdown (never their own request); approval re-checks the limit. */
create or replace function public.rc_decide_drawdown(p_tx uuid, p_approve boolean, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare t public.rc_transactions; a public.rc_accounts;
begin
  select * into t from public.rc_transactions where id = p_tx and kind = 'drawdown';
  if not found then raise exception 'Drawdown not found' using errcode = '22023'; end if;
  select * into a from public.rc_accounts where id = t.account_id for update;
  if not private.is_partner_admin(a.partner_id) then raise exception 'Only the partner''s admin approves drawdowns' using errcode = '42501'; end if;
  if t.requested_by = (select auth.uid()) then raise exception 'You cannot approve your own request' using errcode = '42501'; end if;
  if t.status <> 'pending' then raise exception 'Already decided' using errcode = '22023'; end if;
  if p_approve and t.amount > a.sanctioned_limit - private.rc_utilized(a.id) then raise exception 'Not enough available limit' using errcode = '22023'; end if;
  update public.rc_transactions set status = case when p_approve then 'approved' else 'rejected' end, decided_by = (select auth.uid()), decided_by_name = private.actor_name(), decided_at = now(),
    note = coalesce(nullif(trim(coalesce(p_note, '')), ''), note) where id = p_tx;
  perform private.notify('owner', null, 'Drawdown ' || case when p_approve then 'approved' else 'rejected' end, a.account_name || ' · ₹' || to_char(t.amount, 'FM99,99,99,99,999'), 'finance', '/app/owner/banks?tab=rc');
end $$;

create or replace function public.rc_request_settlement(p_drawdown uuid, p_amount numeric, p_note text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare t public.rc_transactions; a public.rc_accounts; v_side text; v_id uuid;
begin
  select * into t from public.rc_transactions where id = p_drawdown and kind = 'drawdown' and status = 'approved';
  if not found then raise exception 'Choose an approved drawdown' using errcode = '22023'; end if;
  select * into a from public.rc_accounts where id = t.account_id;
  v_side := private.rc_side(a.id);
  if v_side is null then raise exception 'Not allowed' using errcode = '42501'; end if;
  if p_amount is null or p_amount <= 0 or p_amount > private.rc_outstanding(p_drawdown) then raise exception 'Amount must be positive and not more than the outstanding amount' using errcode = '22023'; end if;
  insert into public.rc_settlement_requests (account_id, drawdown_id, amount, requested_side, requested_by, requested_by_name, note)
  values (a.id, p_drawdown, p_amount, v_side, (select auth.uid()), private.actor_name(), nullif(trim(coalesce(p_note, '')), '')) returning id into v_id;
  if v_side = 'dealer' then perform private.notify('bank', a.partner_id, 'Settlement request', a.account_name || ' · ₹' || to_char(p_amount, 'FM99,99,99,99,999'), 'finance', '/app/bank/rc');
  else perform private.notify('owner', null, 'Settlement request from lender', a.account_name || ' · ₹' || to_char(p_amount, 'FM99,99,99,99,999'), 'finance', '/app/owner/banks?tab=rc'); end if;
  return v_id;
end $$;

/** The other side decides: a dealer request is approved by the partner's admin, a partner request by the owner. */
create or replace function public.rc_decide_settlement(p_request uuid, p_approve boolean, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare s public.rc_settlement_requests; a public.rc_accounts;
begin
  select * into s from public.rc_settlement_requests where id = p_request for update;
  if not found or s.status <> 'pending' then raise exception 'Request not found or already decided' using errcode = '22023'; end if;
  select * into a from public.rc_accounts where id = s.account_id;
  if s.requested_side = 'dealer' and not private.is_partner_admin(a.partner_id) then raise exception 'The partner''s admin decides this request' using errcode = '42501'; end if;
  if s.requested_side = 'partner' and not private.is_owner() then raise exception 'The owner decides this request' using errcode = '42501'; end if;
  if s.requested_by = (select auth.uid()) then raise exception 'You cannot approve your own request' using errcode = '42501'; end if;
  if p_approve and s.amount > private.rc_outstanding(s.drawdown_id) then raise exception 'The outstanding amount is now lower than this request' using errcode = '22023'; end if;
  update public.rc_settlement_requests set status = case when p_approve then 'approved' else 'rejected' end, decided_by = (select auth.uid()), decided_by_name = private.actor_name(),
    decided_at = now(), decision_note = nullif(trim(coalesce(p_note, '')), '') where id = s.id;
  if p_approve then
    insert into public.rc_transactions (account_id, kind, parent_id, amount, reference, requested_by, requested_by_name, requested_side, status, decided_by, decided_by_name, decided_at, note)
    values (a.id, 'repayment', s.drawdown_id, s.amount, 'Settlement ' || left(s.id::text, 8), s.requested_by, s.requested_by_name, s.requested_side, 'approved', (select auth.uid()), private.actor_name(), now(), s.note);
  end if;
  if s.requested_side = 'dealer' then perform private.notify('owner', null, 'Settlement ' || case when p_approve then 'approved' else 'rejected' end, a.account_name || ' · ₹' || to_char(s.amount, 'FM99,99,99,99,999'), 'finance', '/app/owner/banks?tab=rc');
  else perform private.notify('bank', a.partner_id, 'Settlement ' || case when p_approve then 'approved' else 'rejected' end, a.account_name || ' · ₹' || to_char(s.amount, 'FM99,99,99,99,999'), 'finance', '/app/bank/rc'); end if;
end $$;

-- ---------------------------------------------------------------- public directory (sanitised)
create or replace function public.finance_directory(p_slug text default null)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x order by (x->>'sort')::int, x->>'display_name'), '[]'::jsonb) from (
    select jsonb_build_object(
      'id', f.id, 'slug', f.slug, 'display_name', f.display_name, 'sort', f.sort,
      'legal_name', case when f.identity_confirmed then f.legal_name end,
      'company_type', case when f.identity_confirmed then f.company_type else 'unverified' end,
      'logo_url', case when f.logo_authorized then f.logo_url end,
      'official_website', case when f.identity_confirmed then f.official_website end,
      'official_contact_url', case when f.identity_confirmed then f.official_contact_url end,
      'customer_support_url', case when f.identity_confirmed then f.customer_support_url end,
      'info_verified', f.verification_status in ('official_verified', 'partnership_confirmed', 'published'),
      'official_partner', f.partnership_status = 'confirmed' and f.verification_status in ('partnership_confirmed', 'published'),
      'description', case when f.verification_status in ('official_verified', 'partnership_confirmed', 'published') then f.description end,
      'eligibility', case when f.verification_status in ('official_verified', 'partnership_confirmed', 'published') then jsonb_strip_nulls(jsonb_build_object(
          'customer_categories', f.eligibility_customer_categories, 'business', f.eligibility_business, 'age', f.eligibility_age,
          'credit', f.eligibility_credit, 'locations', f.eligibility_locations)) end,
      'last_verified_at', f.last_verified_at,
      'categories', coalesce((select jsonb_agg(c.vehicle_category order by c.vehicle_category) from public.finance_partner_vehicle_categories c
                              where c.partner_id = f.id and c.owner_confirmed and c.enabled), '[]'::jsonb),
      'products', coalesce((select jsonb_agg(jsonb_build_object(
          'id', pr.id, 'product_name', pr.product_name, 'vehicle_category', pr.vehicle_category, 'new_or_used', pr.new_or_used, 'product_description', pr.product_description,
          'eligibility', pr.eligibility, 'interest_rate_min', pr.interest_rate_min, 'interest_rate_max', pr.interest_rate_max, 'interest_rate_type', pr.interest_rate_type,
          'loan_amount_min', pr.loan_amount_min, 'loan_amount_max', pr.loan_amount_max, 'max_funding_pct', pr.max_funding_pct, 'min_tenure_months', pr.min_tenure_months,
          'maximum_tenure_months', pr.maximum_tenure_months, 'processing_fee_pct', pr.processing_fee_pct, 'processing_fee_amount', pr.processing_fee_amount,
          'documentation_charges', pr.documentation_charges, 'foreclosure_terms', pr.foreclosure_terms, 'other_charges', pr.other_charges,
          'official_product_url', pr.official_product_url, 'available_through_lovewanshi', pr.lovewanshi_status = 'confirmed', 'last_verified_at', pr.last_verified_at)
          order by pr.sort, pr.product_name)
        from public.finance_partner_products pr where pr.partner_id = f.id and pr.official_status = 'verified' and pr.public_visible), '[]'::jsonb),
      'documents', coalesce((select jsonb_agg(jsonb_build_object('document_name', d.document_name, 'notes', d.notes) order by d.sort, d.document_name)
        from public.finance_partner_documents d where d.partner_id = f.id and d.official_verified), '[]'::jsonb)
    ) x
    from public.finance_partners f
    where f.public_visibility and (p_slug is null or f.slug = p_slug)
  ) s
$$;

revoke all on function public.finance_directory(text), public.submit_finance_enquiry(jsonb) from public;
grant execute on function public.finance_directory(text), public.submit_finance_enquiry(jsonb), public.submit_gold_lead(text, text, numeric, integer, uuid, text),
  public.submit_finance_application(text, text, public.vehicle_category, text, integer, integer, uuid, text, text, text) to anon, authenticated;
do $$ declare f text; begin
  foreach f in array array['public.set_partner_verification(uuid, text, text, text)', 'public.assign_finance_enquiry(uuid, uuid, text)', 'public.withdraw_finance_assignment(uuid, uuid, text)',
    'public.set_finance_enquiry_status(uuid, public.finance_enquiry_status, text)', 'public.add_finance_enquiry_note(uuid, text, boolean)', 'public.attach_finance_document(uuid, text, text)',
    'public.link_partner_member(uuid, text, text)', 'public.set_partner_member(uuid, text, boolean)', 'public.request_partner_member(text, text, text)', 'public.decline_partner_member_request(uuid)',
    'public.rc_summary()', 'public.rc_save_account(uuid, uuid, text, text, numeric, date, date, text, text)', 'public.rc_request_drawdown(uuid, numeric, text, date, uuid, text)',
    'public.rc_decide_drawdown(uuid, boolean, text)', 'public.rc_request_settlement(uuid, numeric, text)', 'public.rc_decide_settlement(uuid, boolean, text)'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
grant execute on function private.my_partner_id(), private.is_partner_admin(uuid), private.can_manage_finance_enquiry(uuid), private.partner_assigned(uuid),
  private.can_view_finance_enquiry(uuid), private.rc_side(uuid), private.rc_utilized(uuid), private.rc_outstanding(uuid) to authenticated;

-- ---------------------------------------------------------------- private document storage
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('finance-documents', 'finance-documents', false, 10485760, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
create or replace function private.can_upload_finance_document(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select (storage.foldername(p_name))[1] ~ '^[0-9a-f-]{36}$' and (storage.foldername(p_name))[2] ~ '^[0-9a-f-]{36}$'
     and exists (select 1 from public.finance_enquiry_documents d join public.finance_enquiries e on e.id = d.enquiry_id
                 where e.id = ((storage.foldername(p_name))[1])::uuid and d.id = ((storage.foldername(p_name))[2])::uuid and d.status in ('requested', 'rejected')
                   and (e.customer_id = private.my_customer_id() or private.can_manage_finance_enquiry(e.id)))
$$;
create or replace function private.can_read_finance_document(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select (storage.foldername(p_name))[1] ~ '^[0-9a-f-]{36}$' and private.can_view_finance_enquiry(((storage.foldername(p_name))[1])::uuid)
$$;
grant execute on function private.can_upload_finance_document(text), private.can_read_finance_document(text) to authenticated;
create policy "finance documents: requested uploads" on storage.objects for insert to authenticated
  with check (bucket_id = 'finance-documents' and (select private.can_upload_finance_document(name)));
create policy "finance documents: authorised readers" on storage.objects for select to authenticated
  using (bucket_id = 'finance-documents' and (select private.can_read_finance_document(name)));

-- ---------------------------------------------------------------- the 13 partners (identity from the client brief; nothing marked verified)
insert into public.finance_partners (slug, display_name, legal_name, short_name, company_type, official_website, identity_confirmed, verification_status, public_visibility, sort, internal_notes) values
  ('sk-finance', 'SK Finance', 'SK Finance Limited', 'SK Finance', 'nbfc', 'https://www.skfin.in/', true, 'information_pending', true, 1, null),
  ('axis-bank', 'Axis Bank', 'Axis Bank Limited', 'Axis', 'private_bank', 'https://www.axis.bank.in/', true, 'information_pending', true, 2, 'Commercial vehicle finance only if confirmed for LOVEWANSHI''s arrangement.'),
  ('au-small-finance-bank', 'AU Small Finance Bank', 'AU Small Finance Bank Limited', 'AU SFB', 'small_finance_bank', 'https://www.au.bank.in/', true, 'information_pending', true, 3, null),
  ('cholamandalam', 'Cholamandalam Finance', 'Cholamandalam Investment and Finance Company Limited', 'Chola', 'nbfc', 'https://www.cholamandalam.com/', true, 'information_pending', true, 4, null),
  ('kogta-finance', 'Kogta Financial', 'Kogta Financial (India) Limited', 'Kogta', 'nbfc', 'https://www.kogta.in/', true, 'information_pending', true, 5, null),
  ('indostar', 'IndoStar Capital', 'IndoStar Capital Finance Limited', 'IndoStar', 'nbfc', null, false, 'unverified', true, 6, 'Official website and products still to be found and verified.'),
  ('kotak-mahindra-bank', 'Kotak Mahindra Bank', 'Kotak Mahindra Bank Limited', 'Kotak', 'private_bank', 'https://www.kotak.bank.in/', true, 'information_pending', true, 7, null),
  ('tvs-credit', 'TVS Credit', 'TVS Credit Services Limited', 'TVS Credit', 'nbfc', 'https://www.tvscredit.com/', true, 'information_pending', true, 8, 'Show only products relevant to LOVEWANSHI''s actual finance arrangements.'),
  ('tiger-finance', 'Tiger Finance', 'Tiger Finance', 'Tiger Finance', 'unverified', null, false, 'unverified', true, 9, 'Confirm the exact legal entity and website with the owner. Do not assume another company using this name is the same partner.'),
  ('vastu-finance', 'Vastu Finance', 'Vastu Finserve India Private Limited', 'Vastu', 'nbfc', 'https://www.vastufinserve.com/', false, 'unverified', true, 10, 'Legal entity suggested in the brief; confirm it is the partner before publishing. Do not show published rates as LOVEWANSHI rates.'),
  ('dugar-finance', 'Dugar Finance', 'Dugar Finance', 'Dugar Finance', 'unverified', null, false, 'unverified', true, 11, 'Confirm full legal name, logo, description, vehicle categories and website before publication.'),
  ('icici-bank', 'ICICI Bank', 'ICICI Bank Limited', 'ICICI', 'private_bank', 'https://www.icici.bank.in/', true, 'information_pending', true, 12, 'Car or equipment finance must be verified separately.'),
  ('baid-finance', 'Baid Finance', 'Baid Finance', 'Baid Finance', 'unverified', null, false, 'unverified', true, 13, 'Confirm the correct legal company and website. Do not assume a similarly named company.');
-- the guard trigger resets verification fields on insert; set the seeded workflow step explicitly and log it
select set_config('lw.system', 'on', true);
update public.finance_partners set verification_status = 'information_pending' where slug in ('sk-finance', 'axis-bank', 'au-small-finance-bank', 'cholamandalam', 'kogta-finance', 'kotak-mahindra-bank', 'tvs-credit', 'icici-bank');
insert into public.finance_partner_verifications (partner_id, from_status, to_status, note, actor)
select id, null, verification_status, 'Created from the client brief. Products are stored as awaiting verification.', 'System' from public.finance_partners;

-- products named in the client brief: stored for the owner to verify, never shown until verified
insert into public.finance_partner_products (partner_id, product_name, vehicle_category, new_or_used, source_note, sort)
select f.id, x.name, x.cat, x.nu, 'Listed in the client brief — verify on the lender''s official website before publishing.', x.sort
from public.finance_partners f join (values
  ('sk-finance', 'Car finance', 'car', 'both', 1), ('sk-finance', 'Commercial vehicle finance', 'commercial', 'both', 2), ('sk-finance', 'Tractor finance', 'tractor', 'both', 3),
  ('sk-finance', 'Construction equipment finance', 'jcb', 'both', 4), ('sk-finance', 'Two-wheeler finance', 'two-wheeler', 'both', 5), ('sk-finance', 'Secured business loan', 'business', 'na', 6),
  ('axis-bank', 'Car finance', 'car', 'both', 1), ('axis-bank', 'Commercial vehicle finance', 'commercial', 'both', 2),
  ('au-small-finance-bank', 'Tractor loan', 'tractor', 'new', 1), ('au-small-finance-bank', 'Used tractor loan', 'tractor', 'used', 2),
  ('au-small-finance-bank', 'Commercial vehicle loan', 'commercial', 'new', 3), ('au-small-finance-bank', 'Used commercial vehicle loan', 'commercial', 'used', 4),
  ('au-small-finance-bank', 'Car loan', 'car', 'both', 5), ('au-small-finance-bank', 'Two-wheeler loan', 'two-wheeler', 'both', 6),
  ('au-small-finance-bank', 'Construction equipment loan', 'jcb', 'both', 7), ('au-small-finance-bank', 'Loan against vehicle', 'loan-against-vehicle', 'na', 8),
  ('cholamandalam', 'Car finance', 'car', 'both', 1), ('cholamandalam', 'Commercial vehicle finance', 'commercial', 'both', 2), ('cholamandalam', 'Tractor and farm equipment finance', 'tractor', 'both', 3),
  ('cholamandalam', 'Construction equipment finance', 'jcb', 'both', 4), ('cholamandalam', 'Two-wheeler finance', 'two-wheeler', 'both', 5), ('cholamandalam', 'Three-wheeler finance', 'three-wheeler', 'both', 6),
  ('kogta-finance', 'Heavy commercial vehicle loan', 'commercial', 'both', 1), ('kogta-finance', 'Light commercial vehicle and MUV loan', 'pickup', 'both', 2), ('kogta-finance', 'Car loan', 'car', 'both', 3),
  ('kogta-finance', 'Tractor loan', 'tractor', 'both', 4), ('kogta-finance', 'Construction equipment loan', 'jcb', 'both', 5), ('kogta-finance', 'MSME loan', 'business', 'na', 6),
  ('indostar', 'Commercial vehicle finance', 'commercial', 'both', 1), ('indostar', 'Used vehicle finance', 'other', 'used', 2), ('indostar', 'Construction equipment finance', 'jcb', 'both', 3),
  ('kotak-mahindra-bank', 'Commercial vehicle finance', 'commercial', 'new', 1), ('kotak-mahindra-bank', 'Used commercial vehicle finance', 'commercial', 'used', 2),
  ('kotak-mahindra-bank', 'Top-up on existing vehicle loan', 'loan-against-vehicle', 'na', 3), ('kotak-mahindra-bank', 'Working capital finance', 'business', 'na', 4),
  ('tvs-credit', 'Tractor loan', 'tractor', 'new', 1), ('tvs-credit', 'Used tractor loan', 'tractor', 'used', 2), ('tvs-credit', 'Used commercial vehicle loan', 'commercial', 'used', 3),
  ('tvs-credit', 'Used car loan', 'car', 'used', 4), ('tvs-credit', 'Used construction equipment loan', 'jcb', 'used', 5), ('tvs-credit', 'Two-wheeler loan', 'two-wheeler', 'both', 6),
  ('tvs-credit', 'Three-wheeler loan', 'three-wheeler', 'both', 7), ('tvs-credit', 'Gold loan', 'gold', 'na', 8),
  ('vastu-finance', 'New car finance', 'car', 'new', 1), ('vastu-finance', 'Used car finance', 'car', 'used', 2),
  ('icici-bank', 'Commercial vehicle loan', 'commercial', 'both', 1), ('icici-bank', 'Truck finance', 'commercial', 'both', 2), ('icici-bank', 'Bus finance', 'commercial', 'both', 3),
  ('icici-bank', 'Tipper finance', 'commercial', 'both', 4), ('icici-bank', 'Light commercial vehicle finance', 'pickup', 'both', 5)
) as x(slug, name, cat, nu, sort) on x.slug = f.slug;
select set_config('lw.system', 'off', true);

-- the owner can remove documents (e.g. to honour a customer's deletion request)
create policy "finance documents: owner deletes" on storage.objects for delete to authenticated
  using (bucket_id = 'finance-documents' and (select private.is_owner()));

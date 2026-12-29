-- =====================================================================
-- APPLIED to the live database on 29 December 2026. Review: docs/DATABASE_MIGRATION_REVIEW.md
--
-- Customer data ownership.
--
-- A customer account may open only the customer record it owns. Ownership is the
-- signed-in Supabase user ID (customers.account_id = auth.uid()). A mobile number is
-- contact information and never gives an account access to a record.
--
--   * Every customer account gets its own record on its first request.
--   * Requests sent without signing in stay in the staff (CRM) records, grouped by
--     mobile number for staff only, as today.
--   * An older staff record is attached to an account only when the owner confirms the
--     person's identity (confirm_customer_link). Nothing is attached automatically.
--   * Existing rows: none is changed or deleted. No RLS policy is changed.
--
-- Rollback: supabase/proposed/rollback/20261227000020_customer_ownership.sql
-- =====================================================================
begin;
set local lock_timeout = '5s';

-- ---------------------------------------------------------------- ownership columns
alter table public.customers
  add column account_id uuid references auth.users (id) on delete set null,
  add column is_account boolean not null default false,
  add constraint customers_account_flag check (account_id is null or is_account);
comment on column public.customers.account_id is 'The signed-in account that owns this record. Only this account sees it as its own.';
comment on column public.customers.is_account is 'true = record of a customer account (stays true if the account is deleted); false = staff record made from requests without sign-in, walk-ins and calls';

-- one record per account; one staff record per mobile number (as today)
create unique index customers_account_key on public.customers (account_id) where account_id is not null;
alter table public.customers drop constraint customers_phone_key;
create unique index customers_staff_phone_key on public.customers (phone) where not is_account;
create index customers_phone_idx on public.customers (phone);

-- Account links that exist before this change were not confirmed by an account ID. They are
-- listed for the owner to review and give no access until the owner confirms them.
create table if not exists private.customer_link_review (
  profile_id uuid not null references public.profiles (id) on delete cascade,
  customer_id uuid not null references public.customers (id) on delete cascade,
  noted_at timestamptz not null default now(),
  primary key (profile_id, customer_id)
);
alter table private.customer_link_review enable row level security;
revoke all on private.customer_link_review from public, anon, authenticated;
insert into private.customer_link_review (profile_id, customer_id)
select p.id, p.customer_id from public.profiles p where p.role = 'customer' and p.customer_id is not null
on conflict do nothing;

-- ---------------------------------------------------------------- who am I
-- every customer policy uses this function, so all of them now depend on the account ID
create or replace function private.my_customer_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select c.id from public.profiles p join public.customers c on c.id = p.customer_id and c.account_id = p.id
  where p.id = (select auth.uid()) and p.role = 'customer' and p.is_active
$$;

create or replace function private.my_recipient_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select case p.role when 'manager' then p.manager_id when 'employee' then p.employee_id
                     when 'bank' then p.bank_id when 'customer' then private.my_customer_id() end
  from public.profiles p where p.id = (select auth.uid()) and p.is_active
$$;

-- ---------------------------------------------------------------- finding or creating the record
create or replace function private.ensure_customer(p_name text, p_phone text, p_location text, p_interest text)
returns public.customers language plpgsql security definer set search_path = '' as $$
declare
  v_phone text := private.normalize_phone(p_phone);
  v_own uuid := private.my_customer_id();
  v_account uuid;          -- set only for a signed-in customer
  v_row public.customers;
  v_emp uuid;
begin
  if v_own is not null then
    select * into v_row from public.customers where id = v_own;
    return v_row;
  end if;
  if v_phone !~ '^[6-9][0-9]{9}$' then
    raise exception 'Enter a valid 10-digit mobile number' using errcode = '22023';
  end if;
  if char_length(trim(coalesce(p_name, ''))) < 2 then
    raise exception 'Name is required' using errcode = '22023';
  end if;
  select p.id into v_account from public.profiles p where p.id = (select auth.uid()) and p.role = 'customer' and p.is_active;

  if v_account is not null then
    select * into v_row from public.customers where account_id = v_account;
  else
    -- staff records only: a request without sign-in never touches an account's record
    select * into v_row from public.customers where phone = v_phone and not is_account;
  end if;

  if v_row.id is null then
    select e.id into v_emp from public.employees e
    where e.status = 'active'
    order by (e.location = p_location) desc, (select count(*) from public.customers c where c.employee_id = e.id), e.joined_at
    limit 1;
    perform set_config('lw.system', 'on', true);
    insert into public.customers (name, phone, location, source, status, employee_id, interest, account_id, is_account)
    values (left(trim(p_name), 100), v_phone, left(coalesce(nullif(trim(p_location), ''), 'Bawdikheda'), 120), 'website', 'lead', v_emp, coalesce(p_interest, 'tractor'),
            v_account, v_account is not null)
    on conflict do nothing
    returning * into v_row;
    perform set_config('lw.system', 'off', true);
    if v_row.id is null then   -- two requests at the same moment: use the record the other one made
      select * into v_row from public.customers c
      where case when v_account is not null then c.account_id = v_account else c.phone = v_phone and not c.is_account end;
    end if;
  end if;

  if v_account is not null then
    perform set_config('lw.system', 'on', true);
    update public.profiles set customer_id = v_row.id where id = v_account and customer_id is distinct from v_row.id;
    perform set_config('lw.system', 'off', true);
  end if;
  return v_row;
end $$;

-- A phone number verified by Supabase Auth creates the account's own record. It does not open an existing one.
create or replace function private.link_or_create_customer(p_profile uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles;
  v_customer uuid;
  v_emp uuid;
begin
  select * into p from public.profiles where id = p_profile;
  if not found or p.role <> 'customer' or not p.phone_verified or coalesce(p.phone, '') !~ '^[6-9][0-9]{9}$' then return; end if;

  select id into v_customer from public.customers where account_id = p.id;
  perform set_config('lw.system', 'on', true);
  if v_customer is null then
    select e.id into v_emp from public.employees e
    where e.status = 'active'
    order by (select count(*) from public.customers c where c.employee_id = e.id), e.joined_at
    limit 1;
    insert into public.customers (name, phone, email, source, status, employee_id, account_id, is_account)
    values (coalesce(nullif(trim(p.full_name), ''), 'New Customer'), p.phone, p.email, 'website', 'lead', v_emp, p.id, true)
    returning id into v_customer;
  end if;
  update public.profiles set customer_id = v_customer where id = p.id and customer_id is distinct from v_customer;

  -- a placeholder name or missing email on the account's own record is filled from the profile
  update public.customers c set
    name = case when c.name = 'New Customer' and coalesce(nullif(trim(p.full_name), ''), 'New Customer') <> 'New Customer' then trim(p.full_name) else c.name end,
    email = coalesce(c.email, p.email)
  where c.id = v_customer and c.account_id = p.id;
  perform set_config('lw.system', 'off', true);
end $$;

create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_verified_phone text := case when new.phone is not null and new.phone <> '' and new.phone_confirmed_at is not null
                                then private.display_phone(new.phone) end;
  v_phone text := coalesce(v_verified_phone, private.display_phone(nullif(meta ->> 'phone', '')));
  v_name text := coalesce(nullif(trim(meta ->> 'full_name'), ''), nullif(trim(meta ->> 'name'), ''), 'New Customer');
  v_dob date;
begin
  begin v_dob := nullif(meta ->> 'date_of_birth', '')::date; exception when others then v_dob := null; end;
  if v_dob is not null and (v_dob <= date '1900-01-01' or v_dob > current_date) then v_dob := null; end if;
  -- every new account is a customer without a customer record; staff roles are set only by the owner's staff-admin function
  insert into public.profiles (id, role, full_name, phone, email, date_of_birth, avatar_url, phone_verified, email_verified)
  values (new.id, 'customer', v_name, v_phone, new.email, v_dob,
          nullif(coalesce(meta ->> 'avatar_url', meta ->> 'picture'), ''),
          v_verified_phone is not null, new.email_confirmed_at is not null)
  on conflict (id) do nothing;
  return new;
end $$;

create or replace function private.sync_profile_from_auth()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_verified_phone text := case when new.phone is not null and new.phone <> '' and new.phone_confirmed_at is not null
                                then private.display_phone(new.phone) end;
begin
  update public.profiles p set
    email = coalesce(new.email, p.email),
    email_verified = (new.email_confirmed_at is not null),
    phone = coalesce(v_verified_phone, p.phone),
    phone_verified = (v_verified_phone is not null),
    updated_at = now()
  where p.id = new.id;
  return new;
end $$;

-- ---------------------------------------------------------------- protected fields
create or replace function private.guard_customer()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_role public.app_role;
begin
  if (select auth.uid()) is null or current_setting('lw.system', true) = 'on' then return new; end if;
  if tg_op = 'INSERT' then
    if new.account_id is not null or new.is_account then raise exception 'Customer accounts are linked only after the owner confirms them' using errcode = '42501'; end if;
    return new;
  end if;
  if new.id is distinct from old.id or new.account_id is distinct from old.account_id or new.is_account is distinct from old.is_account
     or new.joined_at is distinct from old.joined_at then
    raise exception 'Customer ownership cannot be changed here' using errcode = '42501';
  end if;
  v_role := private.my_profile_role();
  if v_role = 'customer' then
    -- a customer may correct only their own name, email and location
    if (to_jsonb(new) - '{name,email,location}'::text[]) is distinct from (to_jsonb(old) - '{name,email,location}'::text[]) then
      raise exception 'You can change only your name, email and location' using errcode = '42501';
    end if;
    if char_length(trim(new.name)) not between 2 and 100 or char_length(new.location) > 120
       or (new.email is not null and (char_length(new.email) > 200 or new.email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$')) then
      raise exception 'Enter a valid name, email and location' using errcode = '22023';
    end if;
  elsif v_role is null or v_role not in ('owner', 'manager', 'employee') then
    raise exception 'You do not have permission to change customer details' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function private.guard_customer() from public, anon, authenticated;
create trigger customers_guard before insert or update on public.customers for each row execute function private.guard_customer();

-- ---------------------------------------------------------------- owner review of uncertain matches
/** Accounts that may belong to an existing staff record. For the owner to check; it changes nothing. */
create function public.customer_link_candidates()
returns table (profile_id uuid, account_name text, account_email text, account_phone text, phone_verified boolean,
  customer_id uuid, customer_name text, customer_since timestamptz, enquiries bigint, finance_enquiries bigint, service_bookings bigint, reason text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_owner() then raise exception 'Only the owner can see this' using errcode = '42501'; end if;
  return query
  select p.id, p.full_name, p.email, p.phone, p.phone_verified, c.id, c.name, c.joined_at,
    (select count(*) from public.enquiries e where e.customer_id = c.id),
    (select count(*) from public.finance_enquiries f where f.customer_id = c.id),
    (select count(*) from public.service_bookings b where b.customer_id = c.id),
    case when r.customer_id is not null then 'Earlier link, never confirmed' when p.phone_verified then 'Same number (verified)' else 'Same number (not verified)' end
  from public.profiles p
  join public.customers c on not c.is_account
  left join private.customer_link_review r on r.profile_id = p.id and r.customer_id = c.id
  where p.role = 'customer' and (r.customer_id is not null or c.phone = p.phone
        or c.phone = (select a.phone from public.customers a where a.account_id = p.id))
  order by c.joined_at;
end $$;
revoke all on function public.customer_link_candidates() from public, anon;
grant execute on function public.customer_link_candidates() to authenticated;

/** The owner gives an account its existing staff record after checking the person's identity. */
create function public.confirm_customer_link(p_profile uuid, p_customer uuid, p_how_checked text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_name text;
begin
  if not private.is_owner() then raise exception 'Only the owner can link a customer account' using errcode = '42501'; end if;
  if char_length(trim(coalesce(p_how_checked, ''))) < 10 then raise exception 'Write how you checked that this is the same person' using errcode = '22023'; end if;
  select full_name into v_name from public.profiles where id = p_profile and role = 'customer' and is_active for update;
  if not found then raise exception 'Choose an active customer account' using errcode = '22023'; end if;
  if exists (select 1 from public.customers where account_id = p_profile) then
    raise exception 'This account already has its own customer record. The two records must be reviewed together before joining them.' using errcode = '22023';
  end if;
  perform set_config('lw.system', 'on', true);
  update public.customers set account_id = p_profile, is_account = true where id = p_customer and not is_account;
  if not found then
    perform set_config('lw.system', 'off', true);
    raise exception 'This customer record cannot be linked' using errcode = '22023';
  end if;
  update public.profiles set customer_id = p_customer where id = p_profile;
  delete from private.customer_link_review where profile_id = p_profile;
  perform set_config('lw.system', 'off', true);
  insert into public.activity_logs (actor, actor_role, action, target)
  values (private.actor_name(), 'owner', 'confirmed the customer account link for', coalesce(v_name, 'customer') || ' (' || left(trim(p_how_checked), 200) || ')');
end $$;
revoke all on function public.confirm_customer_link(uuid, uuid, text) from public, anon;
grant execute on function public.confirm_customer_link(uuid, uuid, text) to authenticated;

-- ---------------------------------------------------------------- forms: an email typed in a form belongs to that request
-- (only change in the two functions below: a request without sign-in no longer fills the email of an existing customer record)
CREATE OR REPLACE FUNCTION public.submit_finance_enquiry(p jsonb)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  if v_cust.email is null and nullif(p->>'email', '') is not null and private.my_customer_id() is not null then update public.customers set email = lower(trim(p->>'email')) where id = v_cust.id; end if;

  perform private.notify('owner', null, 'New finance enquiry', v_ref || ' · ' || v_cust.name || ' · ' || (p->>'vehicle_description'), 'finance', '/app/owner/finance/enquiries/' || v_id);
  if v_emp is not null then
    perform private.notify('employee', v_emp, 'New finance enquiry', v_ref || ' · ' || v_cust.name, 'finance', '/app/employee/finance-leads/' || v_id);
  end if;
  perform private.log('submitted finance enquiry', v_ref || ' (' || v_cust.name || ')');
  return v_ref;
end $function$;

CREATE OR REPLACE FUNCTION public.submit_service_booking(p jsonb)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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

  if v_cust.email is null and nullif(p->>'email', '') is not null and private.my_customer_id() is not null then
    update public.customers set email = lower(trim(p->>'email')) where id = v_cust.id;
  end if;
  perform private.notify('owner', null, 'New service booking', v_ref || ' · ' || v_cust.name || ' · ' || v_brand_name || ' ' || v_model_name, 'service', '/app/owner/service-centre/bookings/' || v_id);
  if v_emp is not null then
    perform private.notify('employee', v_emp, 'New service booking', v_ref || ' · ' || v_cust.name || ' — ' || v_summary, 'service', '/app/employee/service-leads');
  end if;
  perform private.log('booked service', v_ref || ' (' || v_cust.name || ')');
  return v_ref;
end $function$;

commit;

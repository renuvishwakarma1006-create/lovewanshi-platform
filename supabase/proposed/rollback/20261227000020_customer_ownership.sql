-- =====================================================================
-- ROLLBACK of 20261227000020_customer_ownership.sql. Run only if that migration was applied and must be undone.
--   * Undoing it brings the earlier customer matching back, including the problem it fixes. Prefer a forward fix.
--   * Undo 20261227000022 first if it was applied.
--   * Stops without changing anything if a mobile number is now used by two customer records; those
--     records must be reviewed first.
--   * No customer row is deleted. Who owned which record is kept in private.customer_ownership_backup.
-- =====================================================================
begin;
set local lock_timeout = '5s';
do $$ begin
  if to_regprocedure('private.form_gate(text,text,text,jsonb)') is not null then raise exception 'Undo 20261227000022_public_form_protection.sql first'; end if;
  if exists (select 1 from public.customers group by phone having count(*) > 1) then
    raise exception 'Not undone: some mobile numbers are used by more than one customer record. Review those records first.';
  end if;
end $$;

create table if not exists private.customer_ownership_backup (customer_id uuid, account_id uuid, is_account boolean, saved_at timestamptz not null default now());
alter table private.customer_ownership_backup enable row level security;
revoke all on private.customer_ownership_backup from public, anon, authenticated;
insert into private.customer_ownership_backup (customer_id, account_id, is_account) select id, account_id, is_account from public.customers where is_account;

drop trigger customers_guard on public.customers;
drop function private.guard_customer();
drop function public.customer_link_candidates();
drop function public.confirm_customer_link(uuid, uuid, text);

CREATE OR REPLACE FUNCTION private.my_customer_id()
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select p.customer_id from public.profiles p where p.id = (select auth.uid()) and p.role = 'customer' and p.is_active
$function$;

CREATE OR REPLACE FUNCTION private.my_recipient_id()
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select case p.role when 'manager' then p.manager_id when 'employee' then p.employee_id
                     when 'bank' then p.bank_id when 'customer' then p.customer_id end
  from public.profiles p where p.id = (select auth.uid()) and p.is_active
$function$;

CREATE OR REPLACE FUNCTION private.ensure_customer(p_name text, p_phone text, p_location text, p_interest text)
 RETURNS customers
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
end $function$;

CREATE OR REPLACE FUNCTION private.link_or_create_customer(p_profile uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  p public.profiles;
  v_customer uuid;
  v_emp uuid;
begin
  select * into p from public.profiles where id = p_profile;
  if not found or p.role <> 'customer' or not p.phone_verified or coalesce(p.phone, '') !~ '^[6-9][0-9]{9}$' then return; end if;

  if p.customer_id is null then
    select id into v_customer from public.customers where phone = p.phone;
    if v_customer is null then
      select e.id into v_emp from public.employees e
      where e.status = 'active'
      order by (select count(*) from public.customers c where c.employee_id = e.id), e.joined_at
      limit 1;
      insert into public.customers (name, phone, email, source, status, employee_id)
      values (coalesce(nullif(trim(p.full_name), ''), 'New Customer'), p.phone, p.email, 'website', 'lead', v_emp)
      returning id into v_customer;
    end if;
    perform set_config('lw.system', 'on', true);
    update public.profiles set customer_id = v_customer where id = p.id;
    perform set_config('lw.system', 'off', true);
  else
    v_customer := p.customer_id;
  end if;

  -- a placeholder name or missing email on the CRM record is filled from the profile
  update public.customers c set
    name = case when c.name = 'New Customer' and coalesce(nullif(trim(p.full_name), ''), 'New Customer') <> 'New Customer' then trim(p.full_name) else c.name end,
    email = coalesce(c.email, p.email)
  where c.id = v_customer;
end $function$;

CREATE OR REPLACE FUNCTION private.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_verified_phone text := case when new.phone is not null and new.phone <> '' and new.phone_confirmed_at is not null
                                then private.display_phone(new.phone) end;
  v_phone text := coalesce(v_verified_phone, private.display_phone(nullif(meta ->> 'phone', '')));
  v_name text := coalesce(nullif(trim(meta ->> 'full_name'), ''), nullif(trim(meta ->> 'name'), ''), 'New Customer');
  v_dob date;
  v_customer uuid;
begin
  begin v_dob := nullif(meta ->> 'date_of_birth', '')::date; exception when others then v_dob := null; end;
  if v_dob is not null and (v_dob <= date '1900-01-01' or v_dob > current_date) then v_dob := null; end if;
  if v_verified_phone ~ '^[6-9][0-9]{9}$' then
    select id into v_customer from public.customers where phone = v_verified_phone;
  end if;
  -- every new account is a customer; staff roles are set only by the owner's staff-admin function
  insert into public.profiles (id, role, full_name, phone, email, customer_id, date_of_birth, avatar_url, phone_verified, email_verified)
  values (new.id, 'customer', v_name, v_phone, new.email, v_customer, v_dob,
          nullif(coalesce(meta ->> 'avatar_url', meta ->> 'picture'), ''),
          v_verified_phone is not null, new.email_confirmed_at is not null)
  on conflict (id) do nothing;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION private.sync_profile_from_auth()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_verified_phone text := case when new.phone is not null and new.phone <> '' and new.phone_confirmed_at is not null
                                then private.display_phone(new.phone) end;
  v_customer uuid;
begin
  update public.profiles p set
    email = coalesce(new.email, p.email),
    email_verified = (new.email_confirmed_at is not null),
    phone = coalesce(v_verified_phone, p.phone),
    phone_verified = (v_verified_phone is not null),
    updated_at = now()
  where p.id = new.id;

  if v_verified_phone ~ '^[6-9][0-9]{9}$' then
    select id into v_customer from public.customers where phone = v_verified_phone;
    if v_customer is not null then
      update public.profiles set customer_id = v_customer
      where id = new.id and customer_id is null and role = 'customer';
    end if;
  end if;
  return new;
end $function$;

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
  if v_cust.email is null and nullif(p->>'email', '') is not null then update public.customers set email = lower(trim(p->>'email')) where id = v_cust.id; end if;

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

  if v_cust.email is null and nullif(p->>'email', '') is not null then
    update public.customers set email = lower(trim(p->>'email')) where id = v_cust.id;
  end if;
  perform private.notify('owner', null, 'New service booking', v_ref || ' · ' || v_cust.name || ' · ' || v_brand_name || ' ' || v_model_name, 'service', '/app/owner/service-centre/bookings/' || v_id);
  if v_emp is not null then
    perform private.notify('employee', v_emp, 'New service booking', v_ref || ' · ' || v_cust.name || ' — ' || v_summary, 'service', '/app/employee/service-leads');
  end if;
  perform private.log('booked service', v_ref || ' (' || v_cust.name || ')');
  return v_ref;
end $function$;

drop index public.customers_account_key, public.customers_staff_phone_key, public.customers_phone_idx;
alter table public.customers add constraint customers_phone_key unique (phone);
alter table public.customers drop constraint customers_account_flag, drop column account_id, drop column is_account;
-- private.customer_link_review stays (list of earlier links for the owner to review)

commit;

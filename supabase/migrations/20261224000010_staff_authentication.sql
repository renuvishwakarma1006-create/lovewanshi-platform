-- =====================================================================
-- Staff authentication: fixed staff IDs, owner-controlled accounts,
-- deactivation, login rate limiting, and manager operational permissions.
--
--  * Reuses public.profiles (role, links) — no new role or profile tables.
--  * Staff IDs: OWN-001 (owner), MGR-001 (manager), EMP-001…EMP-007.
--    The manager/employee slots are created here WITHOUT accounts; the owner
--    activates each one and sets its password in Owner → Staff accounts
--    (handled by the staff-admin Edge Function with Supabase Auth).
--  * Passwords are never stored here; Supabase Auth hashes them.
-- =====================================================================

-- ---------------------------------------------------------------- identities
alter table public.profiles
  add column if not exists staff_code text,
  add column if not exists is_active boolean not null default true;
alter table public.profiles add constraint profiles_staff_code_key unique (staff_code);
alter table public.profiles add constraint profiles_staff_code_format check (
  staff_code is null
  or (role = 'owner' and staff_code ~ '^OWN-[0-9]{3}$')
  or (role = 'manager' and staff_code ~ '^MGR-[0-9]{3}$')
  or (role = 'employee' and staff_code ~ '^EMP-[0-9]{3}$'));
create unique index if not exists profiles_single_owner on public.profiles (role) where role = 'owner';

alter table public.managers add column if not exists code text;
alter table public.managers add constraint managers_code_key unique (code);
alter table public.managers add constraint managers_code_format check (code is null or code ~ '^MGR-[0-9]{3}$');
alter table public.employees add constraint employees_code_format check (code ~ '^(EMP-[0-9]{3}|LWE-[0-9]+)$');

-- the fixed staff slots (no accounts yet; names are set by the owner on activation)
insert into public.managers (code, name, phone, location) values ('MGR-001', 'MGR-001', '', 'Bawdikheda') on conflict (code) do nothing;
insert into public.employees (code, name, phone, location, manager_id, status)
select 'EMP-' || lpad(i::text, 3, '0'), 'EMP-' || lpad(i::text, 3, '0'), '', 'Bawdikheda', (select id from public.managers where code = 'MGR-001'), 'inactive'
from generate_series(1, 7) i
on conflict (code) do nothing;

-- ---------------------------------------------------------------- login attempts (rate limiting)
create table public.staff_login_attempts (
  id bigint generated always as identity primary key,
  staff_code text not null,
  ip_hash text,
  kind text not null default 'login' check (kind in ('login', 'forgot')),
  ok boolean not null,
  created_at timestamptz not null default now()
);
create index staff_login_attempts_code_idx on public.staff_login_attempts (staff_code, created_at desc);
create index staff_login_attempts_ip_idx on public.staff_login_attempts (ip_hash, created_at desc);
alter table public.staff_login_attempts enable row level security;  -- no policies: only the Edge Function (service role) uses it

-- ---------------------------------------------------------------- helpers respect deactivation
create or replace function private.my_profile_role() returns public.app_role
language sql stable security definer set search_path = '' as $$
  select p.role from public.profiles p where p.id = (select auth.uid()) and p.is_active
$$;
create or replace function private.is_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select p.role = 'owner' from public.profiles p where p.id = (select auth.uid()) and p.is_active), false)
$$;
create or replace function private.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select p.role in ('owner', 'manager', 'employee') from public.profiles p where p.id = (select auth.uid()) and p.is_active), false)
$$;
create or replace function private.is_owner_or_manager() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select p.role in ('owner', 'manager') from public.profiles p where p.id = (select auth.uid()) and p.is_active), false)
$$;
create or replace function private.my_customer_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select p.customer_id from public.profiles p where p.id = (select auth.uid()) and p.role = 'customer' and p.is_active
$$;
create or replace function private.my_employee_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select p.employee_id from public.profiles p where p.id = (select auth.uid()) and p.role = 'employee' and p.is_active
$$;
create or replace function private.my_manager_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select p.manager_id from public.profiles p where p.id = (select auth.uid()) and p.role = 'manager' and p.is_active
$$;
create or replace function private.my_recipient_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select case p.role when 'manager' then p.manager_id when 'employee' then p.employee_id
                     when 'bank' then p.bank_id when 'customer' then p.customer_id end
  from public.profiles p where p.id = (select auth.uid()) and p.is_active
$$;
create or replace function private.can_see_employee(eid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select eid is not null and exists (
    select 1 from public.profiles p
    left join public.employees e on e.id = eid
    where p.id = (select auth.uid()) and p.is_active
      and (p.role = 'owner'
        or (p.role = 'employee' and p.employee_id = eid)
        or (p.role = 'manager' and e.manager_id = p.manager_id))
  )
$$;
create or replace function private.my_bank_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select p.bank_id from public.profiles p
  join public.finance_partner_members m on m.profile_id = p.id and m.partner_id = p.bank_id and m.active
  where p.id = (select auth.uid()) and p.role = 'bank' and p.is_active
$$;
grant execute on function private.is_owner_or_manager() to authenticated;

-- ---------------------------------------------------------------- profile guard
create or replace function private.guard_profile_update()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or current_setting('lw.system', true) = 'on' then
    new.updated_at := now();
    return new;
  end if;
  if not private.is_owner() and (
       new.role is distinct from old.role or new.manager_id is distinct from old.manager_id
    or new.employee_id is distinct from old.employee_id or new.bank_id is distinct from old.bank_id
    or new.customer_id is distinct from old.customer_id or new.staff_code is distinct from old.staff_code
    or new.is_active is distinct from old.is_active) then
    raise exception 'Only the owner can change roles, staff IDs, account status or account links';
  end if;
  if new.staff_code is distinct from old.staff_code then
    raise exception 'Staff IDs are permanent';
  end if;
  if old.id = (select auth.uid()) and (new.role is distinct from old.role or not new.is_active) then
    raise exception 'You cannot change your own role or deactivate your own account';
  end if;
  if not private.is_owner() and (
       new.email is distinct from old.email or new.email_verified is distinct from old.email_verified
    or new.phone_verified is distinct from old.phone_verified
    or (new.phone is distinct from old.phone and old.phone_verified)) then
    raise exception 'Verified email and phone can only be changed through account verification';
  end if;
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------- new accounts: staff login emails are reserved
create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_verified_phone text := case when new.phone is not null and new.phone <> '' and new.phone_confirmed_at is not null
                                then private.display_phone(new.phone) end;
  v_phone text := coalesce(v_verified_phone, private.display_phone(nullif(meta ->> 'phone', '')));
  v_name text := coalesce(nullif(trim(meta ->> 'full_name'), ''), nullif(trim(meta ->> 'name'), ''), 'New Customer');
  v_dob date;
  v_customer uuid;
begin
  -- staff sign-in addresses can only be created by the owner's staff-admin function (app_metadata is server-only)
  if lower(coalesce(new.email, '')) like '%@staff.lovewanshi.internal' and coalesce((new.raw_app_meta_data ->> 'lw_staff')::boolean, false) is not true then
    raise exception 'This email address is reserved';
  end if;
  begin v_dob := nullif(meta ->> 'date_of_birth', '')::date; exception when others then v_dob := null; end;
  if v_dob is not null and (v_dob <= date '1900-01-01' or v_dob > current_date) then v_dob := null; end if;
  if v_verified_phone ~ '^[6-9][0-9]{9}$' then
    select id into v_customer from public.customers where phone = v_verified_phone;
  end if;
  -- every new account is a customer; the staff-admin function sets staff roles afterwards
  insert into public.profiles (id, role, full_name, phone, email, customer_id, date_of_birth, avatar_url, phone_verified, email_verified)
  values (new.id, 'customer', v_name, v_phone, new.email, v_customer, v_dob,
          nullif(coalesce(meta ->> 'avatar_url', meta ->> 'picture'), ''),
          v_verified_phone is not null, new.email_confirmed_at is not null)
  on conflict (id) do nothing;
  return new;
end $$;

-- ---------------------------------------------------------------- owner bootstrap (run once in the SQL editor)
/**
 * Make the business owner's own account OWN-001. The owner first signs up on the website
 * with their email and a password they choose, then runs:  select private.assign_owner('owner@example.com');
 * Not callable from the website.
 */
create or replace function private.assign_owner(p_email text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if exists (select 1 from public.profiles where role = 'owner') then raise exception 'An owner account already exists'; end if;
  select u.id into v_id from auth.users u where lower(u.email) = lower(trim(p_email));
  if v_id is null then raise exception 'No account with that email. Sign up on the website first.'; end if;
  update auth.users set email_confirmed_at = coalesce(email_confirmed_at, now()) where id = v_id;
  perform set_config('lw.system', 'on', true);
  update public.profiles set role = 'owner', staff_code = 'OWN-001', customer_id = null, is_active = true, email_verified = true where id = v_id;
  perform set_config('lw.system', 'off', true);
  return 'OWN-001 is now linked to ' || lower(trim(p_email));
end $$;
revoke all on function private.assign_owner(text) from public, anon, authenticated;

-- ---------------------------------------------------------------- session revocation (service role only)
create or replace function public.staff_revoke_sessions(p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from auth.refresh_tokens where user_id = p_user::text;
  delete from auth.sessions where user_id = p_user;
end $$;
revoke all on function public.staff_revoke_sessions(uuid) from public, anon, authenticated;
grant execute on function public.staff_revoke_sessions(uuid) to service_role;

-- ---------------------------------------------------------------- staff records: owner creates; managers edit only their team's working details
drop policy if exists "owner or team manager inserts employees" on public.employees;
create policy "owner inserts employees" on public.employees for insert to authenticated with check ((select private.is_owner()));
create or replace function private.guard_staff_records()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or current_setting('lw.system', true) = 'on' or private.is_owner() then return new; end if;
  if tg_table_name = 'employees' and (new.code is distinct from old.code or new.manager_id is distinct from old.manager_id or new.status is distinct from old.status) then
    raise exception 'Only the owner can change staff IDs, manager assignments or account status';
  end if;
  return new;
end $$;
create trigger employees_guard before update on public.employees for each row execute function private.guard_staff_records();
create or replace function private.guard_manager_code()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.code is distinct from old.code and current_setting('lw.system', true) is distinct from 'on' and (select auth.uid()) is not null then
    raise exception 'Staff IDs are permanent';
  end if;
  return new;
end $$;
create trigger managers_code_guard before update on public.managers for each row execute function private.guard_manager_code();
create trigger employees_code_guard before update on public.employees for each row execute function private.guard_manager_code();

-- ---------------------------------------------------------------- manager operational permissions
-- vehicles and inventory
drop policy if exists "owner inserts vehicles" on public.vehicles;
drop policy if exists "owner updates vehicles" on public.vehicles;
drop policy if exists "owner deletes vehicles" on public.vehicles;
create policy "owner or manager inserts vehicles" on public.vehicles for insert to authenticated with check ((select private.is_owner_or_manager()));
create policy "owner or manager updates vehicles" on public.vehicles for update to authenticated using ((select private.is_owner_or_manager())) with check ((select private.is_owner_or_manager()));
create policy "owner or manager deletes vehicles" on public.vehicles for delete to authenticated using ((select private.is_owner_or_manager()));

-- service centre catalogue
do $$ declare t text; begin
  foreach t in array array['service_categories', 'vehicle_brands', 'vehicle_models', 'service_catalog', 'service_catalog_models', 'service_packages',
                           'spare_part_categories', 'spare_parts', 'spare_part_compatibility'] loop
    execute format('drop policy if exists "owner inserts" on public.%I', t);
    execute format('drop policy if exists "owner updates" on public.%I', t);
    execute format('drop policy if exists "owner deletes" on public.%I', t);
    execute format('create policy "owner or manager inserts" on public.%I for insert to authenticated with check ((select private.is_owner_or_manager()))', t);
    execute format('create policy "owner or manager updates" on public.%I for update to authenticated using ((select private.is_owner_or_manager())) with check ((select private.is_owner_or_manager()))', t);
    execute format('create policy "owner or manager deletes" on public.%I for delete to authenticated using ((select private.is_owner_or_manager()))', t);
  end loop;
end $$;
drop policy if exists "managers update stock" on public.spare_parts;  -- now covered by the manager policies above

-- finance partner information (publication, verification and portal access stay owner-only)
drop policy if exists "owner updates partners" on public.finance_partners;
create policy "owner or manager updates partners" on public.finance_partners for update to authenticated
  using ((select private.is_owner_or_manager())) with check ((select private.is_owner_or_manager()));
do $$ declare t text; begin
  foreach t in array array['finance_partner_products', 'finance_partner_vehicle_categories', 'finance_partner_documents', 'finance_partner_contacts'] loop
    execute format('drop policy if exists "owner inserts" on public.%I', t);
    execute format('drop policy if exists "owner updates" on public.%I', t);
    execute format('drop policy if exists "owner deletes" on public.%I', t);
    execute format('create policy "owner or manager inserts" on public.%I for insert to authenticated with check ((select private.is_owner_or_manager()))', t);
    execute format('create policy "owner or manager updates" on public.%I for update to authenticated using ((select private.is_owner_or_manager())) with check ((select private.is_owner_or_manager()))', t);
    execute format('create policy "owner or manager deletes" on public.%I for delete to authenticated using ((select private.is_owner_or_manager()))', t);
  end loop;
end $$;
create or replace function private.guard_finance_partner()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if current_setting('lw.system', true) = 'on' or (select auth.uid()) is null then return new; end if;
  if tg_op = 'INSERT' then
    new.verification_status := 'unverified'; new.partnership_status := 'not_confirmed'; new.last_verified_at := null;
    return new;
  end if;
  new.verification_status := old.verification_status; new.partnership_status := old.partnership_status; new.last_verified_at := old.last_verified_at;
  if not private.is_owner() and (new.identity_confirmed is distinct from old.identity_confirmed or new.public_visibility is distinct from old.public_visibility
     or new.logo_authorized is distinct from old.logo_authorized or new.slug is distinct from old.slug) then
    raise exception 'Only the owner can confirm identity, publish, authorise logos or change web addresses';
  end if;
  return new;
end $$;

-- catalogue / partner images
drop policy if exists "catalog media: owner uploads" on storage.objects;
drop policy if exists "catalog media: owner updates" on storage.objects;
drop policy if exists "catalog media: owner deletes" on storage.objects;
create policy "catalog media: owner or manager uploads" on storage.objects for insert to authenticated with check (bucket_id = 'catalog-media' and (select private.is_owner_or_manager()));
create policy "catalog media: owner or manager updates" on storage.objects for update to authenticated using (bucket_id = 'catalog-media' and (select private.is_owner_or_manager()));
create policy "catalog media: owner or manager deletes" on storage.objects for delete to authenticated using (bucket_id = 'catalog-media' and (select private.is_owner_or_manager()));

-- business reports
create policy "managers read business figures" on public.business_monthly for select to authenticated using ((select private.my_profile_role()) = 'manager');

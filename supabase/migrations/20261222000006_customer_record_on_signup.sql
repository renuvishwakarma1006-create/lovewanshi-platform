-- =====================================================================
-- Give every registered customer with a verified Indian mobile number a
-- customer record in the CRM (or link the existing one with that number),
-- so new website accounts appear for the team straight away.
-- Email-only accounts get their record on their first enquiry, as before.
-- =====================================================================

-- Lets trusted server-side helpers change account links without tripping the guard.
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
    or new.customer_id is distinct from old.customer_id) then
    raise exception 'Only the owner can change roles or account links';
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

create or replace function private.link_or_create_customer(p_profile uuid)
returns void language plpgsql security definer set search_path = '' as $$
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
end $$;

-- after a profile is created by sign-up
create or replace function private.after_profile_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.link_or_create_customer(new.id);
  return new;
end $$;
drop trigger if exists profiles_after_insert on public.profiles;
create trigger profiles_after_insert after insert on public.profiles
  for each row execute function private.after_profile_insert();

-- after the phone is verified later, or the name is filled in
create or replace function private.after_profile_update()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.role = 'customer' and (new.phone_verified is distinct from old.phone_verified or new.phone is distinct from old.phone or new.full_name is distinct from old.full_name) then
    perform private.link_or_create_customer(new.id);
  end if;
  return new;
end $$;
drop trigger if exists profiles_after_update on public.profiles;
create trigger profiles_after_update after update of phone, phone_verified, full_name on public.profiles
  for each row execute function private.after_profile_update();

revoke execute on function private.link_or_create_customer(uuid) from public, anon, authenticated;

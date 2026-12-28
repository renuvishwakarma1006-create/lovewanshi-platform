-- =====================================================================
-- APPLIED to the live database on 28 December 2026. Guide: docs/OWNER_TWO_STEP_AND_SALES.md
--
-- Two-step login, checked by the database.
--
--   * An account that has set up two-step login (an app such as Google Authenticator) counts as staff
--     only after the 6-digit code was entered. With the password alone it sees and changes nothing.
--   * An account without two-step login works exactly as before. Applying this file locks nobody out.
--   * Existing rows: none is changed. No table, column or policy is added or changed.
--
-- Independent of the other proposed files.
-- Rollback: supabase/proposed/rollback/20261228000028_owner_two_step.sql
-- =====================================================================
begin;
set local lock_timeout = '5s';

/** True when this account has no two-step login, or when the code was entered in this session. */
create function private.second_step_ok() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select auth.jwt()) ->> 'aal', 'aal1') = 'aal2'
      or not exists (select 1 from auth.mfa_factors f where f.user_id = (select auth.uid()) and f.status = 'verified')
$$;
revoke all on function private.second_step_ok() from public;
grant execute on function private.second_step_ok() to anon, authenticated, service_role;

-- the same functions as before, each with "and private.second_step_ok()"
create or replace function private.my_profile_role() returns public.app_role
language sql stable security definer set search_path = '' as $$
  select p.role from public.profiles p where p.id = (select auth.uid()) and p.is_active and private.second_step_ok()
$$;
create or replace function private.is_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select p.role = 'owner' from public.profiles p where p.id = (select auth.uid()) and p.is_active and private.second_step_ok()), false)
$$;
create or replace function private.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select p.role in ('owner', 'manager', 'employee') from public.profiles p where p.id = (select auth.uid()) and p.is_active and private.second_step_ok()), false)
$$;
create or replace function private.is_owner_or_manager() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select p.role in ('owner', 'manager') from public.profiles p where p.id = (select auth.uid()) and p.is_active and private.second_step_ok()), false)
$$;
create or replace function private.my_employee_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select p.employee_id from public.profiles p where p.id = (select auth.uid()) and p.role = 'employee' and p.is_active and private.second_step_ok()
$$;
create or replace function private.my_manager_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select p.manager_id from public.profiles p where p.id = (select auth.uid()) and p.role = 'manager' and p.is_active and private.second_step_ok()
$$;
create or replace function private.can_see_employee(eid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select eid is not null and exists (
    select 1 from public.profiles p
    left join public.employees e on e.id = eid
    where p.id = (select auth.uid()) and p.is_active and private.second_step_ok()
      and (p.role = 'owner'
        or (p.role = 'employee' and p.employee_id = eid)
        or (p.role = 'manager' and e.manager_id = p.manager_id))
  )
$$;
create or replace function private.my_bank_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select p.bank_id from public.profiles p
  join public.finance_partner_members m on m.profile_id = p.id and m.partner_id = p.bank_id and m.active
  where p.id = (select auth.uid()) and p.role = 'bank' and p.is_active and private.second_step_ok()
$$;
create or replace function private.is_partner_admin(p_partner uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.second_step_ok() and exists (select 1 from public.finance_partner_members m join public.profiles p on p.id = m.profile_id
                 where m.profile_id = (select auth.uid()) and m.partner_id = p_partner and m.active and m.member_role = 'partner_admin' and p.role = 'bank')
$$;
commit;

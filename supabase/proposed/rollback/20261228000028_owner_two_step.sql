-- =====================================================================
-- ROLLBACK of 20261228000028_owner_two_step.sql. Run only if that migration was applied and must be undone.
--   * No row is changed. The website still asks for the code, but the database no longer insists on it.
-- =====================================================================
begin;
set local lock_timeout = '5s';
CREATE OR REPLACE FUNCTION private.my_profile_role()
 RETURNS public.app_role
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select p.role from public.profiles p where p.id = (select auth.uid()) and p.is_active
$function$;
CREATE OR REPLACE FUNCTION private.is_owner()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce((select p.role = 'owner' from public.profiles p where p.id = (select auth.uid()) and p.is_active), false)
$function$;
CREATE OR REPLACE FUNCTION private.is_staff()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce((select p.role in ('owner', 'manager', 'employee') from public.profiles p where p.id = (select auth.uid()) and p.is_active), false)
$function$;
CREATE OR REPLACE FUNCTION private.is_owner_or_manager()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce((select p.role in ('owner', 'manager') from public.profiles p where p.id = (select auth.uid()) and p.is_active), false)
$function$;
CREATE OR REPLACE FUNCTION private.my_employee_id()
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select p.employee_id from public.profiles p where p.id = (select auth.uid()) and p.role = 'employee' and p.is_active
$function$;
CREATE OR REPLACE FUNCTION private.my_manager_id()
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select p.manager_id from public.profiles p where p.id = (select auth.uid()) and p.role = 'manager' and p.is_active
$function$;
CREATE OR REPLACE FUNCTION private.can_see_employee(eid uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select eid is not null and exists (
    select 1 from public.profiles p
    left join public.employees e on e.id = eid
    where p.id = (select auth.uid()) and p.is_active
      and (p.role = 'owner'
        or (p.role = 'employee' and p.employee_id = eid)
        or (p.role = 'manager' and e.manager_id = p.manager_id))
  )
$function$;
CREATE OR REPLACE FUNCTION private.my_bank_id()
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select p.bank_id from public.profiles p
  join public.finance_partner_members m on m.profile_id = p.id and m.partner_id = p.bank_id and m.active
  where p.id = (select auth.uid()) and p.role = 'bank' and p.is_active
$function$;
CREATE OR REPLACE FUNCTION private.is_partner_admin(p_partner uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (select 1 from public.finance_partner_members m join public.profiles p on p.id = m.profile_id
                 where m.profile_id = (select auth.uid()) and m.partner_id = p_partner and m.active and m.member_role = 'partner_admin' and p.role = 'bank')
$function$;
drop function private.second_step_ok();
commit;

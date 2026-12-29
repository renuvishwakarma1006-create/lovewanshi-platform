-- =====================================================================
-- ROLLBACK of 20261229000034_shared_team.sql. Run only if that file was applied and must be undone.
--   * Every manager sees only the own team again. No customer, enquiry or employee is changed.
--   * Which managers shared a team is forgotten (the column goes).
-- =====================================================================
begin;
set local lock_timeout = '5s';
drop trigger notifications_team_copy on public.notifications;
drop function private.copy_to_team();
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
alter policy "managers visible to owner, self and own team" on public.managers using (
  (select private.is_owner()) or id = (select private.my_manager_id())
  or id = (select e.manager_id from public.employees e where e.id = (select private.my_employee_id())));
alter policy "enquiries visible by scope" on public.enquiries using (
  (select private.is_owner()) or (select private.can_see_employee(employee_id))
  or manager_id = (select private.my_manager_id()) or customer_id = (select private.my_customer_id()));
alter policy "staff update enquiries in scope" on public.enquiries
  using ((select private.is_owner()) or (select private.can_see_employee(employee_id)) or manager_id = (select private.my_manager_id()))
  with check ((select private.is_owner()) or (select private.can_see_employee(employee_id)) or manager_id = (select private.my_manager_id()));
alter policy "owner or team manager updates employees" on public.employees
  using ((select private.is_owner()) or manager_id = (select private.my_manager_id()))
  with check ((select private.is_owner()) or manager_id = (select private.my_manager_id()));
create or replace function public.automation_daily_report(p_day date default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  d date := coalesce(p_day, (now() at time zone 'Asia/Kolkata')::date);
  t0 timestamptz := d::timestamp at time zone 'Asia/Kolkata';
  t1 timestamptz := (d + 1)::timestamp at time zone 'Asia/Kolkata';
  rows jsonb;
begin
  select coalesce(jsonb_agg(x order by x->>'code'), '[]'::jsonb) into rows from (
    select jsonb_build_object(
      'employee_id', e.id, 'code', e.code, 'name', e.name, 'manager_id', e.manager_id,
      'enquiries', (select count(*) from public.enquiries q where q.employee_id = e.id and q.created_at >= t0 and q.created_at < t1),
      'calls', (select count(*) from public.call_logs c where c.employee_id = e.id and c.called_at >= t0 and c.called_at < t1),
      'calls_connected', (select count(*) from public.call_logs c where c.employee_id = e.id and c.outcome = 'connected' and c.called_at >= t0 and c.called_at < t1),
      'followups_completed', (select count(*) from public.follow_ups f where f.employee_id = e.id and f.status = 'completed' and f.due_at >= t0 and f.due_at < t1),
      'followups_pending', (select count(*) from public.follow_ups f where f.employee_id = e.id and f.status in ('scheduled', 'rescheduled') and f.due_at >= now()),
      'callbacks_overdue', (select count(*) from public.follow_ups f where f.employee_id = e.id and f.status in ('scheduled', 'rescheduled') and f.due_at < now()),
      'finance_handled', (select count(*) from public.finance_enquiries f where f.employee_id = e.id and f.updated_at >= t0 and f.updated_at < t1)
                       + (select count(distinct h.application_id) from public.finance_status_history h join public.finance_applications a on a.id = h.application_id where a.employee_id = e.id and h.created_at >= t0 and h.created_at < t1),
      'finance_approved', (select count(*) from public.finance_enquiries f where f.employee_id = e.id and f.status in ('approved', 'disbursed'))
                        + (select count(*) from public.finance_applications a where a.employee_id = e.id and a.status in ('approved', 'completed')),
      'finance_rejected', (select count(*) from public.finance_enquiries f where f.employee_id = e.id and f.status = 'rejected')
                        + (select count(*) from public.finance_applications a where a.employee_id = e.id and a.status = 'rejected'),
      'finance_pending', (select count(*) from public.finance_enquiries f where f.employee_id = e.id and f.status not in ('approved', 'disbursed', 'rejected', 'closed'))
                       + (select count(*) from public.finance_applications a where a.employee_id = e.id and a.status in ('submitted', 'under-review', 'documents-required'))
    ) x
    from public.employees e where e.status <> 'inactive'
  ) s;

  return jsonb_build_object(
    'day', d, 'generated_at', now(), 'mode', (select mode from public.automation_settings where id), 'site_url', (select site_url from public.automation_settings where id),
    'dedupe_day', to_char(d, 'YYYY-MM-DD'),
    'employees', rows,
    'recipients', jsonb_build_object(
      'owner', private.au_owner(),
      -- each manager receives only their own team
      'managers', (select coalesce(jsonb_agg(private.au_manager(m.id) || jsonb_build_object('employee_ids', (select coalesce(jsonb_agg(e.id), '[]'::jsonb) from public.employees e where e.manager_id = m.id and e.status <> 'inactive'))), '[]'::jsonb) from public.managers m)
    ));
end $$;
drop trigger managers_team_with on public.managers;
drop function private.guard_team_with();
alter table public.managers drop column team_with;
drop function private.same_team(uuid, uuid);
commit;

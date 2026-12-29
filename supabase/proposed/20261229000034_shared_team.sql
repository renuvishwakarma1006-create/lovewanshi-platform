-- =====================================================================
-- APPLIED to production on 29 December 2026. Apply after 20261229000033_security_hardening.sql.
--
-- Two managers can manage the same team. Each employee keeps one manager on the record; a manager who works
-- "with" another one (managers.team_with) sees and handles everything of that team, and the other way round.
--
--   * managers.team_with: empty (as today) = the manager has only the own team. Only the owner can set it.
--   * Access rules for managers compare the team instead of the single manager: employees, customers, enquiries,
--     follow-ups, calls, sales, service, gold and finance requests of the team. Owner, employees, bank users,
--     customers and visitors see exactly what they saw before.
--   * RC limits are not shared by this: the owner gives them to each manager separately, as before.
--   * A notification for one manager of a shared team also goes to the other one (not personal messages from the
--     owner, and not RC messages). The daily report covers the whole team for both.
--   * No existing row is changed by this file. The team itself is set in supabase/one-time/20261229_shared_team.sql.
--
-- Rollback: supabase/proposed/rollback/20261229000034_shared_team.sql
-- =====================================================================
begin;
set local lock_timeout = '5s';

alter table public.managers add column team_with uuid references public.managers (id) on delete set null;
alter table public.managers add constraint managers_team_with_other check (team_with <> id);
comment on column public.managers.team_with is 'Manages the same team as this manager. Empty: own team only.';

/** One manager leads, the others point to that one; no chains. */
create function private.guard_team_with() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.team_with is not null and (exists (select 1 from public.managers m where m.id = new.team_with and m.team_with is not null)
    or exists (select 1 from public.managers m where m.team_with = new.id)) then
    raise exception 'Separate the teams first, then choose the manager again' using errcode = '22023';
  end if;
  return new;
end $$;
revoke all on function private.guard_team_with() from public;
create trigger managers_team_with before insert or update of team_with on public.managers for each row execute function private.guard_team_with();

/** Do these two managers manage the same team? A manager is always in the same team as themselves. */
create function private.same_team(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select a is not null and b is not null and (a = b or exists (
    select 1 from public.managers x join public.managers y on coalesce(x.team_with, x.id) = coalesce(y.team_with, y.id) where x.id = a and y.id = b))
$$;
revoke all on function private.same_team(uuid, uuid) from public;
grant execute on function private.same_team(uuid, uuid) to authenticated, service_role;

-- ---------------------------------------------------------------- access rules
create or replace function private.can_see_employee(eid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select eid is not null and exists (
    select 1 from public.profiles p
    left join public.employees e on e.id = eid
    where p.id = (select auth.uid()) and p.is_active and private.second_step_ok()
      and (p.role = 'owner'
        or (p.role = 'employee' and p.employee_id = eid)
        or (p.role = 'manager' and private.same_team(e.manager_id, p.manager_id)))
  )
$$;
alter policy "managers visible to owner, self and own team" on public.managers using (
  (select private.is_owner()) or private.same_team(id, (select private.my_manager_id()))
  or id = (select e.manager_id from public.employees e where e.id = (select private.my_employee_id())));
alter policy "enquiries visible by scope" on public.enquiries using (
  (select private.is_owner()) or (select private.can_see_employee(employee_id))
  or private.same_team(manager_id, (select private.my_manager_id())) or customer_id = (select private.my_customer_id()));
alter policy "staff update enquiries in scope" on public.enquiries
  using ((select private.is_owner()) or (select private.can_see_employee(employee_id)) or private.same_team(manager_id, (select private.my_manager_id())))
  with check ((select private.is_owner()) or (select private.can_see_employee(employee_id)) or private.same_team(manager_id, (select private.my_manager_id())));
alter policy "owner or team manager updates employees" on public.employees
  using ((select private.is_owner()) or private.same_team(manager_id, (select private.my_manager_id())))
  with check ((select private.is_owner()) or private.same_team(manager_id, (select private.my_manager_id())));

-- ---------------------------------------------------------------- notifications
create function private.copy_to_team() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if current_setting('lw.team_copy', true) = 'on' then return null; end if; -- this one is a copy already
  perform set_config('lw.team_copy', 'on', true);
  insert into public.notifications (recipient_role, recipient_id, title, body, kind, link)
  select 'manager', m.id, new.title, new.body, new.kind, new.link from public.managers m
  where m.id <> new.recipient_id and private.same_team(m.id, new.recipient_id);
  perform set_config('lw.team_copy', 'off', true);
  return null;
end $$;
revoke all on function private.copy_to_team() from public;
create trigger notifications_team_copy after insert on public.notifications for each row
  when (new.recipient_role = 'manager' and new.recipient_id is not null and new.kind <> 'message' and coalesce(new.link, '') not like '/app/manager/rc%')
  execute function private.copy_to_team();

-- ---------------------------------------------------------------- daily report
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
      -- each manager receives only their own team, and managers of one team receive the same figures
      'managers', (select coalesce(jsonb_agg(private.au_manager(m.id) || jsonb_build_object('employee_ids', (select coalesce(jsonb_agg(e.id), '[]'::jsonb) from public.employees e where private.same_team(e.manager_id, m.id) and e.status <> 'inactive'))), '[]'::jsonb) from public.managers m)
    ));
end $$;
commit;

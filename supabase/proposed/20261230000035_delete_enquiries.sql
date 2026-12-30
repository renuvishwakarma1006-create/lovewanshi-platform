-- =====================================================================
-- APPLIED to production on 30 December 2026. Apply after 20261229000034_shared_team.sql.
--
-- Staff can delete an enquiry (a duplicate, a wrong number, a test). It is taken out of every list, count, report and
-- reminder, and kept in deleted_enquiries, so that the owner or the manager can bring it back with its reminders and calls.
--
--   * Who may delete: exactly those who may change the enquiry today (the owner, the managers of the team, the employee
--     who looks after it). Who may bring it back: the owner and the managers of the team.
--   * An enquiry with a sale stays: the sale refers to it.
--   * The customer, the calls and the sales are not deleted.
--   * No existing row is changed by this file.
--
-- Rollback: supabase/proposed/rollback/20261230000035_delete_enquiries.sql
-- =====================================================================
begin;
set local lock_timeout = '5s';

create table public.deleted_enquiries (
  id uuid primary key,                              -- the id the enquiry had, and gets again
  ref text not null,
  customer_id uuid not null references public.customers (id) on delete cascade,
  manager_id uuid references public.managers (id) on delete set null,
  employee_id uuid references public.employees (id) on delete set null,
  enquiry jsonb not null,
  follow_ups jsonb not null default '[]'::jsonb,
  notes jsonb not null default '[]'::jsonb,         -- negotiation notes of those follow-ups
  call_ids uuid[] not null default '{}',
  reason text not null check (char_length(reason) between 2 and 300),
  deleted_by uuid,
  deleted_by_name text not null,
  deleted_at timestamptz not null default now()
);
create index deleted_enquiries_customer_idx on public.deleted_enquiries (customer_id);
create index deleted_enquiries_manager_idx on public.deleted_enquiries (manager_id);
create index deleted_enquiries_employee_idx on public.deleted_enquiries (employee_id);
comment on table public.deleted_enquiries is 'Enquiries taken out by staff. Written only by delete_enquiry and restore_enquiry.';
alter table public.deleted_enquiries enable row level security;
revoke all on public.deleted_enquiries from public, anon, authenticated;
grant select on public.deleted_enquiries to authenticated;

/** May the signed-in person bring this one back? The owner, and the managers of the team it belongs to. */
create function private.can_restore_enquiry(p_manager uuid, p_employee uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.is_owner() or (private.my_manager_id() is not null
    and (private.same_team(p_manager, private.my_manager_id()) or private.can_see_employee(p_employee))), false)
$$;
revoke all on function private.can_restore_enquiry(uuid, uuid) from public, anon;
grant execute on function private.can_restore_enquiry(uuid, uuid) to authenticated, service_role;
create policy "deleted enquiries: owner and the managers of the team" on public.deleted_enquiries for select to authenticated
  using ((select private.can_restore_enquiry(manager_id, employee_id)));

/** Takes one enquiry out of the lists and keeps a full copy. */
create function public.delete_enquiry(p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  e public.enquiries%rowtype; v_reason text := nullif(trim(coalesce(p_reason, '')), ''); v_sale text; v_who text := private.actor_name(); v_name text; m record;
  v_manager uuid;
begin
  select * into e from public.enquiries where id = p_id for update;
  -- the same people who may change it; the same answer when it does not exist
  if not found or not coalesce(private.is_owner() or private.can_see_employee(e.employee_id) or private.same_team(e.manager_id, private.my_manager_id()), false) then
    raise exception 'This enquiry is not in your list' using errcode = '42501';
  end if;
  if v_reason is null or char_length(v_reason) not between 2 and 300 then raise exception 'Choose why it is deleted' using errcode = '22023'; end if;
  select s.ref into v_sale from public.sales s where s.enquiry_id = e.id limit 1;
  if v_sale is not null then raise exception 'This enquiry belongs to the sale %, so it stays in the list', v_sale using errcode = '22023'; end if;

  v_manager := coalesce(e.manager_id, (select x.manager_id from public.employees x where x.id = e.employee_id));
  insert into public.deleted_enquiries (id, ref, customer_id, manager_id, employee_id, enquiry, follow_ups, notes, call_ids, reason, deleted_by, deleted_by_name)
  values (e.id, e.ref, e.customer_id, v_manager, e.employee_id, to_jsonb(e),
    (select coalesce(jsonb_agg(to_jsonb(f)), '[]'::jsonb) from public.follow_ups f where f.enquiry_id = e.id),
    (select coalesce(jsonb_agg(to_jsonb(n)), '[]'::jsonb) from public.negotiation_notes n join public.follow_ups f on f.id = n.follow_up_id where f.enquiry_id = e.id),
    (select coalesce(array_agg(c.id), '{}') from public.call_logs c where c.enquiry_id = e.id),
    v_reason, (select auth.uid()), v_who);
  -- a message about it that has not gone out yet is not needed any more
  update public.automation_events set status = 'skipped', last_error = 'The enquiry was deleted' where entity_table = 'enquiries' and entity_id = e.id and status = 'pending';
  delete from public.follow_ups where enquiry_id = e.id;
  delete from public.enquiries where id = e.id;

  select c.name into v_name from public.customers c where c.id = e.customer_id;
  insert into public.activity_logs (actor, actor_role, action, target)
  values (v_who, (select p.role from public.profiles p where p.id = (select auth.uid())), 'deleted the enquiry', e.ref || ' · ' || coalesce(v_name, '') || ': ' || v_reason);
  -- the owner and the managers of the team are told, except the person who did it
  if not private.is_owner() then
    perform private.notify('owner', null, 'Enquiry deleted · ' || e.ref, coalesce(v_name, '') || ' · ' || v_reason || ' · by ' || v_who, 'activity', '/app/owner/enquiries');
  end if;
  perform set_config('lw.team_copy', 'on', true); -- each manager of the team gets it once, from here
  for m in select x.id from public.managers x where x.id is distinct from private.my_manager_id() and private.same_team(x.id, v_manager) loop
    perform private.notify('manager', m.id, 'Enquiry deleted · ' || e.ref, coalesce(v_name, '') || ' · ' || v_reason || ' · by ' || v_who, 'activity', '/app/manager/cases');
  end loop;
  perform set_config('lw.team_copy', 'off', true);
end $$;

/** Puts a deleted enquiry back with its number, its reminders, their notes and the calls. */
create function public.restore_enquiry(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare d public.deleted_enquiries%rowtype; e public.enquiries%rowtype;
begin
  select * into d from public.deleted_enquiries where id = p_id for update;
  if not found or not private.can_restore_enquiry(d.manager_id, d.employee_id) then raise exception 'This enquiry is not in your list' using errcode = '42501'; end if;
  e := jsonb_populate_record(null::public.enquiries, d.enquiry);
  -- what has gone in the meantime is left empty instead of stopping the return
  if not exists (select 1 from public.vehicles v where v.id = e.vehicle_id) then e.vehicle_id := null; end if;
  if not exists (select 1 from public.employees x where x.id = e.employee_id) then e.employee_id := null; end if;
  if not exists (select 1 from public.managers x where x.id = e.manager_id) then e.manager_id := null; end if;
  e.customer_id := d.customer_id;
  perform set_config('lw.restore', 'on', true); -- it is not a new enquiry: no assignment message, no email
  insert into public.enquiries select (e).*;
  insert into public.follow_ups select f.* from jsonb_populate_recordset(null::public.follow_ups, d.follow_ups) f where exists (select 1 from public.employees x where x.id = f.employee_id);
  insert into public.negotiation_notes select n.* from jsonb_populate_recordset(null::public.negotiation_notes, d.notes) n where exists (select 1 from public.follow_ups f where f.id = n.follow_up_id);
  update public.call_logs set enquiry_id = e.id where id = any (d.call_ids) and enquiry_id is null;
  perform set_config('lw.restore', '', true);
  delete from public.deleted_enquiries where id = d.id;
  insert into public.activity_logs (actor, actor_role, action, target)
  values (private.actor_name(), (select p.role from public.profiles p where p.id = (select auth.uid())), 'brought back the enquiry', d.ref);
end $$;
revoke all on function public.delete_enquiry(uuid, text), public.restore_enquiry(uuid) from public, anon;
grant execute on function public.delete_enquiry(uuid, text), public.restore_enquiry(uuid) to authenticated;

-- an enquiry that comes back is not announced as a new one
drop trigger automation_enquiries on public.enquiries;
create trigger automation_enquiries after insert or update of employee_id on public.enquiries for each row
  when (coalesce(current_setting('lw.restore', true), '') <> 'on') execute function private.automation_capture();
drop trigger whatsapp_enquiry on public.enquiries;
create trigger whatsapp_enquiry after insert on public.enquiries for each row
  when (coalesce(current_setting('lw.restore', true), '') <> 'on') execute function private.queue_whatsapp('enquiry');
commit;

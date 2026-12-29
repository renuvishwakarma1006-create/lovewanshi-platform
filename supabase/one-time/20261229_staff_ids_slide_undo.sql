-- Undo of 20261229_staff_ids_slide.sql: MGR-002 becomes EMP-001 again and EMP-001 … EMP-006 move back down.
-- Refused, with nothing changed, once somebody else was put under MGR-002 or a new employee ID was added.
begin;
select set_config('lw.system', 'on', true);
do $$
declare v_mgr uuid; v_emp uuid; v_uid uuid; v_code text; v_from text; v_to text; i int;
begin
  lock table public.employees, public.managers, public.profiles in share row exclusive mode;
  select substring(target from 'LWE-[0-9]+') into v_code from public.activity_logs where action = 'changed staff IDs' and actor_role = 'owner' order by created_at desc limit 1;
  select id into v_mgr from public.managers where code = 'MGR-002';
  select id into v_emp from public.employees where code = v_code and manager_id = v_mgr;
  select id into v_uid from public.profiles where staff_code = 'MGR-002' and manager_id = v_mgr;
  if v_mgr is null or v_emp is null or v_uid is null then raise exception 'The change was not made, or was undone already'; end if;
  if exists (select 1 from public.employees where code between 'EMP-007' and 'EMP-899') then raise exception 'A new employee ID was added after the change'; end if;
  if exists (select 1 from public.employees where manager_id = v_mgr and id <> v_emp) or exists (select 1 from public.enquiries where manager_id = v_mgr)
    or exists (select 1 from public.rc_access where manager_id = v_mgr) then raise exception 'MGR-002 is in use'; end if;
  for i in reverse 7..2 loop
    v_from := 'EMP-' || lpad((i - 1)::text, 3, '0'); v_to := 'EMP-' || lpad(i::text, 3, '0');
    update public.employees set code = v_to, name = case when name = v_from then v_to else name end where code = v_from;
    update auth.users u set raw_app_meta_data = u.raw_app_meta_data || jsonb_build_object('staff_code', v_to) from public.profiles p where p.id = u.id and p.staff_code = v_from;
    update public.profiles set staff_code = v_to where staff_code = v_from;
    update public.staff_login_attempts set staff_code = v_to where staff_code = v_from;
  end loop;
  update public.employees set code = 'EMP-001', status = 'active', manager_id = (select id from public.managers where code = 'MGR-001') where id = v_emp;
  update public.profiles set role = 'employee', staff_code = 'EMP-001', employee_id = v_emp, manager_id = null where id = v_uid;
  update auth.users set raw_app_meta_data = raw_app_meta_data || '{"staff_code":"EMP-001"}'::jsonb where id = v_uid;
  update public.staff_login_attempts set staff_code = 'EMP-001' where staff_code = 'MGR-002';
  perform public.staff_revoke_sessions(v_uid);
  delete from public.managers where id = v_mgr;
  insert into public.activity_logs (actor, actor_role, action, target) values ('Owner', 'owner', 'undid the change of staff IDs', 'MGR-002 is EMP-001 again');
end $$;
commit;

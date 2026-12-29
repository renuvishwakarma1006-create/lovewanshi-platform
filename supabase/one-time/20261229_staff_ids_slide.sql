-- One time only, at the owner's request. Run it once, by hand; it is not a migration.
--
--   EMP-001 becomes manager MGR-002, and every later employee moves up one ID:
--   EMP-002 → EMP-001, EMP-003 → EMP-002 … EMP-007 → EMP-006.
--
-- * Everybody keeps their own login account, password, recovery email, customers and past work.
--   Only the Staff ID changes (and the role of the first person).
-- * The first person's old employee record stays, closed, under an LWE number, because their
--   customers, calls and reminders hang on it. It moves into their own team, so they still see them.
-- * The sign-in history moves with the person: it decides from which address an ID may still
--   sign in while somebody else is guessing its password.
-- * Older lines of the activity log keep the ID that was right on that day; one new line explains the change.
-- All or nothing. It refuses to run twice or on any other starting point. Undo: 20261229_staff_ids_slide_undo.sql
begin;
select set_config('lw.system', 'on', true);
do $$
declare v_emp public.employees; v_uid uuid; v_mgr uuid; v_old text; v_from text; v_to text; i int;
begin
  lock table public.employees, public.managers, public.profiles in share row exclusive mode;
  select * into v_emp from public.employees where code = 'EMP-001';
  select id into v_uid from public.profiles where staff_code = 'EMP-001' and role = 'employee' and employee_id = v_emp.id and is_active;
  if v_emp.id is null or v_uid is null then raise exception 'EMP-001 is not an active employee account'; end if;
  if exists (select 1 from public.managers where code = 'MGR-002') or exists (select 1 from public.profiles where staff_code = 'MGR-002') then raise exception 'MGR-002 exists already'; end if;
  if (select count(*) from public.employees where code between 'EMP-001' and 'EMP-007') <> 7 or exists (select 1 from public.employees where code between 'EMP-008' and 'EMP-899') then
    raise exception 'The employee IDs are not exactly EMP-001 to EMP-007';
  end if;
  if exists (select 1 from public.profiles p join public.employees e on e.id = p.employee_id where p.role = 'employee' and p.staff_code is distinct from e.code) then
    raise exception 'A login and its employee record have different IDs';
  end if;

  -- 1. the first person becomes a manager; the login moves first, so that closing the employee record does not close it
  insert into public.managers (code, name, phone, email, location, hue, joined_at)
    values ('MGR-002', v_emp.name, coalesce(v_emp.phone, ''), v_emp.email, v_emp.location, v_emp.hue, v_emp.joined_at) returning id into v_mgr;
  update public.profiles set role = 'manager', staff_code = 'MGR-002', manager_id = v_mgr, employee_id = null where id = v_uid;
  update auth.users set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"staff_code":"MGR-002"}'::jsonb where id = v_uid;
  v_old := 'LWE-' || nextval('public.employee_code_seq');
  update public.employees set code = v_old, status = 'inactive', manager_id = v_mgr where id = v_emp.id;
  update public.staff_login_attempts set staff_code = 'MGR-002' where staff_code = 'EMP-001';
  perform public.staff_revoke_sessions(v_uid);  -- the new role starts with a new sign-in

  -- 2. everybody else moves up one, lowest first, so that the ID is always free
  for i in 2..7 loop
    v_from := 'EMP-' || lpad(i::text, 3, '0'); v_to := 'EMP-' || lpad((i - 1)::text, 3, '0');
    update public.employees set code = v_to, name = case when name = v_from then v_to else name end where code = v_from;
    update auth.users u set raw_app_meta_data = coalesce(u.raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('staff_code', v_to)
      from public.profiles p where p.id = u.id and p.staff_code = v_from;
    update public.profiles set staff_code = v_to where staff_code = v_from;
    update public.staff_login_attempts set staff_code = v_to where staff_code = v_from;
  end loop;

  insert into public.activity_logs (actor, actor_role, action, target)
    values ('Owner', 'owner', 'changed staff IDs', 'EMP-001 is now MGR-002; EMP-002 to EMP-007 are now EMP-001 to EMP-006; old record ' || v_old);
end $$;
commit;

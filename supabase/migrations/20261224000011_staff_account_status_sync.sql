-- One place decides whether a staff account can sign in: profiles.is_active.
-- Deactivating blocks sign-in (auth.users.banned_until) and ends every session.
-- The employee status shown on the dashboards stays in step with the account,
-- whichever of the two the owner changes.
create or replace function private.apply_account_status()
returns trigger language plpgsql security definer set search_path = '' as $$
declare prev text := current_setting('lw.system', true);
begin
  if new.is_active is distinct from old.is_active then
    update auth.users set banned_until = case when new.is_active then null else 'infinity'::timestamptz end where id = new.id;
    if not new.is_active then
      delete from auth.refresh_tokens where user_id = new.id::text;
      delete from auth.sessions where user_id = new.id;
    end if;
    if new.employee_id is not null then
      perform set_config('lw.system', 'on', true);
      update public.employees set status = case when new.is_active then 'active'::public.employee_status else 'inactive'::public.employee_status end
       where id = new.employee_id and (status = 'inactive') = new.is_active;
      perform set_config('lw.system', coalesce(prev, ''), true);
    end if;
  end if;
  return null;
end $$;
create trigger profiles_account_status after update of is_active on public.profiles for each row execute function private.apply_account_status();

create or replace function private.sync_employee_account()
returns trigger language plpgsql security definer set search_path = '' as $$
declare prev text := current_setting('lw.system', true);
begin
  if new.status is distinct from old.status and (new.status = 'inactive' or old.status = 'inactive') then
    perform set_config('lw.system', 'on', true);
    update public.profiles set is_active = (new.status <> 'inactive') where employee_id = new.id and is_active is distinct from (new.status <> 'inactive');
    perform set_config('lw.system', coalesce(prev, ''), true);
  end if;
  return null;
end $$;
create trigger employees_account_sync after update of status on public.employees for each row execute function private.sync_employee_account();

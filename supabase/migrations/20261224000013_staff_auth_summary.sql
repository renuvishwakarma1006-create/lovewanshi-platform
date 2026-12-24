-- Sign-in email and last sign-in time for staff accounts, in one call, for the owner's
-- Staff accounts list. Only the service role (the staff-admin Edge Function) can call it.
create or replace function public.staff_auth_summary()
returns table (id uuid, email text, last_sign_in_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select u.id, u.email::text, u.last_sign_in_at
  from auth.users u join public.profiles p on p.id = u.id
  where p.staff_code is not null
$$;
revoke all on function public.staff_auth_summary() from public, anon, authenticated;
grant execute on function public.staff_auth_summary() to service_role;

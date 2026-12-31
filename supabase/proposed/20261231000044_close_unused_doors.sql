-- File 44. Three doors that nobody used are closed. Nothing changes for visitors, customers, staff or finance partners.
--  1. The helper functions of the schema "private" could be run by every database user, also by visitors who are not signed in.
--     The website's API never offered that schema, so nobody could reach them from outside; now the database itself refuses too.
--     Visitors keep the four that the public pages need (to see published services, reviews and to send a photo with a booking).
--  2. A function made in the future is closed for visitors until a file opens it on purpose.
--  3. Visitors could ask for the list of all files in the public photo folder, also of photos that are not published.
--     Now only the owner and managers can. The photos themselves open as before, with their address.
begin;
set local lock_timeout = '5s';

do $$
declare
  f regprocedure;
  v_keep regprocedure[] := array['private.is_staff()', 'private.is_owner()', 'private.my_customer_id()', 'private.booking_photo_ok(text)']::regprocedure[];
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'private'::regnamespace and p.prokind = 'f'
             and exists (select 1 from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a where a.grantee = 0) loop
    execute format('revoke execute on function %s from public', f);
    execute format('grant execute on function %s to authenticated, service_role', f); -- they had it through "everybody"
  end loop;
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'private'::regnamespace and p.prokind = 'f' and has_function_privilege('anon', p.oid, 'execute') and not p.oid::regprocedure = any (v_keep) loop
    execute format('revoke execute on function %s from anon', f);
  end loop;
  foreach f in array v_keep loop execute format('grant execute on function %s to anon', f); end loop;
end $$;

alter default privileges revoke execute on functions from public;
alter default privileges in schema public revoke execute on functions from anon;
alter default privileges in schema private grant execute on functions to authenticated, service_role;

drop policy "catalog media: public read" on storage.objects;
create policy "catalog media: owner and managers list" on storage.objects for select to authenticated
  using (bucket_id = 'catalog-media' and (select private.is_owner_or_manager()));
commit;

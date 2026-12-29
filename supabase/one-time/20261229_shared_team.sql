-- One time, asked for by the owner on 29 December 2026: both managers manage the same team, and the vehicle
-- category "Pickup" is called "Loading vehicles". Apply after supabase/proposed/20261229000034_shared_team.sql.
-- Undo: update public.managers set team_with = null where code = 'MGR-002';
--       update public.service_categories set name = 'Pickup vehicles', tagline = 'Pickups and light commercial vehicles' where slug = 'pickups';
begin;
do $$
declare n int;
begin
  update public.managers set team_with = (select id from public.managers where code = 'MGR-001') where code = 'MGR-002' and team_with is null;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'MGR-002 was not found or shares a team already'; end if;
  update public.service_categories set name = 'Loading vehicles', tagline = 'Loading vehicles and light commercial vehicles' where slug = 'pickups' and name = 'Pickup vehicles';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'The category was not found or has the new name already'; end if;
  insert into public.activity_logs (actor, actor_role, action, target) values ('System', 'system', 'shared one team between', 'MGR-001 and MGR-002');
end $$;
commit;

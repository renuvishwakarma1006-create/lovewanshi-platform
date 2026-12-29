-- One time, asked for by the owner on 29 December 2026: both managers manage the same team.
-- Apply after supabase/proposed/20261229000034_shared_team.sql.
-- Undo: Owner → Managers → open one of them → "Separate the teams".
do $$
declare n int;
begin
  update public.managers set team_with = (select id from public.managers where code = 'MGR-001') where code = 'MGR-002' and team_with is null;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'MGR-002 was not found or shares a team already'; end if;
  insert into public.activity_logs (actor, actor_role, action, target) values ('System', 'system', 'shared one team between', 'MGR-001, MGR-002');
end $$;

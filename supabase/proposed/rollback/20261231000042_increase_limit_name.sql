-- ROLLBACK of 20261231000042_increase_limit_name.sql: the message to the owner and the managers gets its earlier title back.
do $$
declare
  f regproc := 'public.rc_record'::regproc; -- there is one function of this name
  d text := pg_get_functiondef(f);
begin
  if position('''Increase limit to confirm''' in d) = 0 then raise exception 'File 42 is not applied. Nothing was changed.'; end if;
  execute replace(d, '''Increase limit to confirm''', '''Utilization of limit to confirm''');
end $$;

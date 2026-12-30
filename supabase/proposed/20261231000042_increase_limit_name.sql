-- File 42. One new name in a message to the owner and the managers:
--   "Utilization of limit to confirm"  ->  "Increase limit to confirm"
-- Nothing else changes: no table, no rule, no figure, no permission, and messages that were already sent keep their text.
-- The function is taken as it is now, the one text is exchanged, and it is saved again (create or replace keeps its grants).
do $$
declare
  f regproc := 'public.rc_record'::regproc; -- there is one function of this name
  d text := pg_get_functiondef(f);
  n int := (length(d) - length(replace(d, '''Utilization of limit to confirm''', ''))) / length('''Utilization of limit to confirm''');
begin
  if position('''Increase limit to confirm''' in d) > 0 and n = 0 then return; end if; -- already done
  if n <> 1 then raise exception 'File 42 stopped: the text was found % times instead of once. Nothing was changed.', n; end if;
  execute replace(d, '''Utilization of limit to confirm''', '''Increase limit to confirm''');
end $$;

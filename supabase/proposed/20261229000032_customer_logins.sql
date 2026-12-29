-- =====================================================================
-- APPLIED to production on 29 December 2026. Review: docs/CUSTOMER_LOGINS.md
-- Apply after 20261227000020_customer_ownership.sql.
--
-- For the owner's page "Customer logins": a customer who makes a login starts with a new, empty
-- record. When the office already has a record of the same person, the owner can join the two.
--
--   * customer_login_list()        what waits for a decision, and what was decided
--   * join_customer_login()        the login gets the office record. When the login already has its own
--                                  record, both become one: the older record stays, and every request,
--                                  note, sale and reminder of the newer one moves into it
--   * mark_customer_login_different()   "not the same person": the pair leaves the list
--   * undo_customer_login()        takes one decision back
--
--   * Nothing is joined automatically. Only the owner can call these functions.
--   * No existing table, column, function, policy or row is changed by applying this file.
--   * One new table, private.customer_login_decisions, which the API cannot reach. It keeps what is
--     needed to undo a decision: a copy of the record that was joined into the other one, and the IDs
--     of the rows that moved. It is deleted together with the customer record or the login.
--
-- Rollback: supabase/proposed/rollback/20261229000032_customer_logins.sql
-- =====================================================================
begin;
set local lock_timeout = '5s';
do $$ begin
  if to_regprocedure('public.confirm_customer_link(uuid,uuid,text)') is null or to_regprocedure('public.move_clients(uuid,uuid,uuid)') is null then
    raise exception 'Apply 20261227000020_customer_ownership.sql and 20261228000030_customer_details.sql first';
  end if;
end $$;

create table private.customer_login_decisions (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  -- joined: the record that stayed; different: the office record
  customer_id uuid not null references public.customers (id) on delete cascade,
  decision text not null check (decision in ('joined', 'different')),
  how_checked text check (decision <> 'joined' or char_length(how_checked) >= 10),
  removed jsonb,                        -- copy of the record that was joined into the other one
  changed jsonb not null default '{}',  -- fields filled in on the record that stayed: {"field": [before, after]}
  moved jsonb not null default '{}',    -- {"table": [row IDs]}
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz not null default clock_timestamp(),
  undone_at timestamptz
);
create unique index customer_login_decisions_different_key on private.customer_login_decisions (profile_id, customer_id) where decision = 'different' and undone_at is null;
create index customer_login_decisions_customer_idx on private.customer_login_decisions (customer_id);
alter table private.customer_login_decisions enable row level security;
revoke all on private.customer_login_decisions from public, anon, authenticated;

-- ---------------------------------------------------------------- helpers
/** Everything that belongs to one customer record goes to another one. Finds the tables by their link to customers, so a new table is included. */
create function private.move_customer_rows(p_from uuid, p_to uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r record; v_ids jsonb; v_all jsonb := '{}'; v_left boolean;
begin
  for r in
    select c.conrelid::regclass::text t, a.attname::text col
    from pg_catalog.pg_constraint c join pg_catalog.pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.contype = 'f' and c.confrelid = 'public.customers'::regclass and c.connamespace = 'public'::regnamespace
      and c.conrelid not in ('public.profiles'::regclass, 'public.saved_vehicles'::regclass)
    order by 1
  loop
    execute format('with m as (update %s set %I = $1 where %I = $2 returning id) select jsonb_agg(id) from m', r.t, r.col, r.col) into v_ids using p_to, p_from;
    if v_ids is not null then v_all := v_all || jsonb_build_object(r.t, v_ids); end if;
    execute format('select exists (select 1 from %s where %I = $1)', r.t, r.col) into v_left using p_from;
    if v_left then raise exception 'Some rows could not be moved. Nothing was changed.'; end if;
  end loop;
  with m as (update public.notifications set recipient_id = p_to where recipient_role = 'customer' and recipient_id = p_from returning id) select jsonb_agg(id) into v_ids from m;
  if v_ids is not null then v_all := v_all || jsonb_build_object('public.notifications', v_ids); end if;
  -- the same vehicle can be saved in both records
  select jsonb_agg(vehicle_id) into v_ids from public.saved_vehicles where customer_id = p_from;
  if v_ids is not null then
    v_all := v_all || jsonb_build_object('saved_before', coalesce((select jsonb_agg(vehicle_id) from public.saved_vehicles where customer_id = p_to), '[]'), 'public.saved_vehicles', v_ids);
    insert into public.saved_vehicles (customer_id, vehicle_id, created_at) select p_to, vehicle_id, created_at from public.saved_vehicles where customer_id = p_from on conflict do nothing;
    delete from public.saved_vehicles where customer_id = p_from;
  end if;
  return v_all;
end $$;

/**
 * p_drop is joined into p_keep. Empty fields of p_keep are filled from p_drop; nothing that is filled in is overwritten.
 * Returns what is needed to take it back.
 */
create function private.merge_customers(p_keep uuid, p_drop uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare k jsonb; d jsonb; v_new jsonb; v_changed jsonb := '{}'; v_moved jsonb; f text; v_row public.customers;
begin
  select to_jsonb(c) into k from public.customers c where c.id = p_keep;
  select to_jsonb(c) into d from public.customers c where c.id = p_drop;
  if k is null or d is null or p_keep = p_drop then raise exception 'Choose two customer records' using errcode = '22023'; end if;
  v_new := k;
  foreach f in array array['email', 'father_name', 'address', 'village', 'tehsil', 'district', 'state', 'pincode', 'other_details', 'employee_id'] loop
    if coalesce(k ->> f, '') = '' and coalesce(d ->> f, '') <> '' then v_new := v_new || jsonb_build_object(f, d -> f); end if;
  end loop;
  if k ->> 'name' = 'New Customer' and d ->> 'name' <> 'New Customer' then v_new := v_new || jsonb_build_object('name', d -> 'name'); end if;
  v_new := v_new || jsonb_build_object('status', case when 'customer' in (k ->> 'status', d ->> 'status') then 'customer' when 'active' in (k ->> 'status', d ->> 'status') then 'active'
                                                      when 'lead' in (k ->> 'status', d ->> 'status') then 'lead' else 'inactive' end,
    'joined_at', case when (d ->> 'joined_at')::timestamptz < (k ->> 'joined_at')::timestamptz then d -> 'joined_at' else k -> 'joined_at' end);
  select coalesce(jsonb_object_agg(n.key, jsonb_build_array(k -> n.key, n.value)), '{}') into v_changed from jsonb_each(v_new) n where n.value is distinct from k -> n.key;

  v_moved := private.move_customer_rows(p_drop, p_keep);
  update public.profiles set customer_id = p_keep where customer_id = p_drop;
  delete from public.customers where id = p_drop;
  v_row := jsonb_populate_record(null::public.customers, v_new);
  update public.customers set name = v_row.name, email = v_row.email, father_name = v_row.father_name, address = v_row.address, village = v_row.village, tehsil = v_row.tehsil,
    district = v_row.district, state = v_row.state, pincode = v_row.pincode, other_details = v_row.other_details, employee_id = v_row.employee_id, status = v_row.status, joined_at = v_row.joined_at
  where id = p_keep;
  return jsonb_build_object('removed', d, 'changed', v_changed, 'moved', v_moved);
end $$;

/** What the owner sees of one record when comparing. */
create function private.customer_card(c public.customers) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', c.id, 'name', c.name, 'phone', c.phone, 'email', c.email, 'father_name', c.father_name, 'location', c.location,
    'address', nullif(concat_ws(', ', c.address, c.village, c.tehsil, c.district, c.state, c.pincode), ''), 'since', c.joined_at, 'source', c.source, 'status', c.status,
    'employee', (select e.name from public.employees e where e.id = c.employee_id),
    'requests', (select count(*) from public.enquiries x where x.customer_id = c.id) + (select count(*) from public.finance_enquiries x where x.customer_id = c.id)
      + (select count(*) from public.finance_applications x where x.customer_id = c.id) + (select count(*) from public.service_bookings x where x.customer_id = c.id)
      + (select count(*) from public.gold_leads x where x.customer_id = c.id) + (select count(*) from public.spare_part_enquiries x where x.customer_id = c.id),
    'sales', (select count(*) from public.sales x where x.customer_id = c.id and x.status <> 'cancelled'),
    'notes', (select count(*) from public.interactions x where x.customer_id = c.id),
    'last_contact', (select max(x.created_at) from public.interactions x where x.customer_id = c.id))
$$;
revoke all on function private.move_customer_rows(uuid, uuid), private.merge_customers(uuid, uuid), private.customer_card(public.customers) from public, anon, authenticated;

-- ---------------------------------------------------------------- the list
create function public.customer_login_list() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_owner() then raise exception 'Only the owner can see this' using errcode = '42501'; end if;
  return jsonb_build_object(
    'waiting', coalesce((select jsonb_agg(w.x order by w.at desc) from (
      select p.created_at at, jsonb_build_object(
        'login', jsonb_build_object('id', p.id, 'name', p.full_name, 'email', p.email, 'phone', p.phone, 'since', p.created_at, 'email_confirmed', p.email_verified, 'phone_confirmed', p.phone_verified),
        'own', case when a.id is not null then private.customer_card(a) end,
        'office', private.customer_card(c),
        'same_phone', coalesce(c.phone = p.phone, false) or coalesce(c.phone = a.phone, false),
        'same_email', coalesce(lower(c.email) = lower(p.email), false)) x
      from public.profiles p
      left join public.customers a on a.account_id = p.id
      join public.customers c on not c.is_account and (c.phone = p.phone or c.phone = a.phone or lower(c.email) = lower(p.email)
        or exists (select 1 from private.customer_link_review r where r.profile_id = p.id and r.customer_id = c.id))
      where p.role = 'customer' and p.is_active
        and not exists (select 1 from private.customer_login_decisions d where d.profile_id = p.id and d.customer_id = c.id and d.decision = 'different' and d.undone_at is null)) w), '[]'),
    'decided', coalesce((select jsonb_agg(v.x order by v.at desc) from (
      select d.decided_at at, jsonb_build_object('id', d.id, 'decision', d.decision, 'how', d.how_checked, 'at', d.decided_at, 'by', b.full_name,
        'login', jsonb_build_object('name', p.full_name, 'email', p.email, 'phone', p.phone), 'record', jsonb_build_object('id', c.id, 'name', c.name, 'phone', c.phone),
        'two_records', d.removed is not null) x
      from private.customer_login_decisions d join public.profiles p on p.id = d.profile_id join public.customers c on c.id = d.customer_id left join public.profiles b on b.id = d.decided_by
      where d.undone_at is null order by d.decided_at desc limit 100) v), '[]'));
end $$;

-- ---------------------------------------------------------------- the decisions
/** The owner has checked that this login and this office record are the same person. */
create function public.join_customer_login(p_profile uuid, p_customer uuid, p_how_checked text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles; o public.customers; a public.customers;
  v_how text := left(trim(coalesce(p_how_checked, '')), 200);
  v_keep uuid := p_customer; v_info jsonb := '{}';
begin
  if not private.is_owner() then raise exception 'Only the owner can join a customer login' using errcode = '42501'; end if;
  if char_length(v_how) < 10 then raise exception 'Write how you checked that this is the same person' using errcode = '22023'; end if;
  select * into p from public.profiles where id = p_profile and role = 'customer' and is_active for update;
  if not found then raise exception 'Choose an active customer login' using errcode = '22023'; end if;
  perform 1 from public.customers where id = p_customer or account_id = p_profile order by id for update;
  select * into o from public.customers where id = p_customer and not is_account;
  if not found then raise exception 'This customer record cannot be joined. Please reload the page.' using errcode = '22023'; end if;
  select * into a from public.customers where account_id = p_profile;

  if a.id is not null then
    -- one employee looks after the client: the one of the office record, if that person still works here
    if a.employee_id is distinct from o.employee_id then
      if exists (select 1 from public.employees where id = o.employee_id and status <> 'inactive') then perform public.move_clients(o.employee_id, a.id);
      elsif exists (select 1 from public.employees where id = a.employee_id and status <> 'inactive') then perform public.move_clients(a.employee_id, o.id);
      end if;
    end if;
    -- the older record stays; after an earlier join it is the login's record, so that the earlier one can still be taken back
    v_keep := case when o.joined_at <= a.joined_at and not exists (select 1 from private.customer_login_decisions d where d.customer_id = a.id and d.decision = 'joined' and d.undone_at is null)
                   then o.id else a.id end;
  end if;

  perform set_config('lw.system', 'on', true);
  if a.id is not null then v_info := private.merge_customers(v_keep, case when v_keep = o.id then a.id else o.id end); end if;
  update public.customers set account_id = p_profile, is_account = true where id = v_keep;
  update public.profiles set customer_id = v_keep where id = p_profile;
  delete from private.customer_link_review where profile_id = p_profile;
  perform set_config('lw.system', 'off', true);

  insert into private.customer_login_decisions (profile_id, customer_id, decision, how_checked, removed, changed, moved, decided_by)
  values (p_profile, v_keep, 'joined', v_how, v_info -> 'removed', coalesce(v_info -> 'changed', '{}'), coalesce(v_info -> 'moved', '{}'), (select auth.uid()));
  -- the customer can read this note too
  insert into public.interactions (customer_id, type, text, by_name)
  values (v_keep, 'note', 'Website login joined with the office record' || case when a.phone <> o.phone then '. Mobile numbers: ' || o.phone || ', ' || a.phone else '' end, private.actor_name());
  perform private.notify('customer', v_keep, 'Your earlier records are in your account', 'You can now see your earlier enquiries and requests with us here.', 'message', '/app/customer');
  perform private.log('joined the customer login with the office record of', o.name || ' (' || v_how || ')');
end $$;

/** The login and the office record belong to two people, for example one family with one number. */
create function public.mark_customer_login_different(p_profile uuid, p_customer uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_name text;
begin
  if not private.is_owner() then raise exception 'Only the owner can do this' using errcode = '42501'; end if;
  if not exists (select 1 from public.profiles where id = p_profile and role = 'customer') then raise exception 'Choose a customer login' using errcode = '22023'; end if;
  select name into v_name from public.customers where id = p_customer and not is_account;
  if not found then raise exception 'This customer record cannot be chosen. Please reload the page.' using errcode = '22023'; end if;
  insert into private.customer_login_decisions (profile_id, customer_id, decision, decided_by) values (p_profile, p_customer, 'different', (select auth.uid())) on conflict do nothing;
  if found then perform private.log('marked a customer login as a different person than', v_name); end if;
end $$;

/** Takes one decision back. The customer stops seeing the office record at once. */
create function public.undo_customer_login(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  l private.customer_login_decisions; k public.customers; v_removed public.customers; v_back public.customers;
  v_office uuid; v_login_record uuid; v_twin uuid; r record; v_undo jsonb;
begin
  if not private.is_owner() then raise exception 'Only the owner can do this' using errcode = '42501'; end if;
  select * into l from private.customer_login_decisions where id = p_id and undone_at is null for update;
  if not found then raise exception 'This was already taken back. Please reload the page.' using errcode = '22023'; end if;

  if l.decision = 'joined' then
    if exists (select 1 from private.customer_login_decisions d where d.profile_id = l.profile_id and d.decision = 'joined' and d.undone_at is null and d.decided_at > l.decided_at) then
      raise exception 'This login was joined again later. Take the later one back first.' using errcode = '22023';
    end if;
    select * into k from public.customers where id = l.customer_id for update;
    if k.account_id is distinct from l.profile_id then raise exception 'This record no longer belongs to that login' using errcode = '22023'; end if;
    perform set_config('lw.system', 'on', true);

    -- fields that were filled in from the other record become as before, unless somebody has changed them since
    select jsonb_object_agg(e.key, e.value -> 0) into v_undo from jsonb_each(l.changed) e where to_jsonb(k) -> e.key = e.value -> 1;
    v_back := jsonb_populate_record(k, coalesce(v_undo, '{}'));
    v_removed := jsonb_populate_record(null::public.customers, l.removed);
    if l.removed is null then v_office := k.id;                                                             -- the login had no record of its own
    elsif v_removed.account_id is not null then v_office := k.id; v_login_record := v_removed.id;           -- the login's own record comes back
    else v_office := v_removed.id; v_login_record := k.id;                                                  -- the office record comes back
    end if;
    update public.customers set name = v_back.name, email = v_back.email, father_name = v_back.father_name, address = v_back.address, village = v_back.village, tehsil = v_back.tehsil,
      district = v_back.district, state = v_back.state, pincode = v_back.pincode, other_details = v_back.other_details, employee_id = v_back.employee_id, status = v_back.status, joined_at = v_back.joined_at,
      account_id = case when k.id = v_office then null else account_id end
    where id = k.id;

    if l.removed is not null then
      v_removed.is_account := true;                                                                         -- the office record is marked below
      insert into public.customers values (v_removed.*);
      for r in select m.key t, m.value ids from jsonb_each(l.moved) m where m.key not in ('saved_before', 'public.saved_vehicles', 'public.notifications') loop
        execute format('update %s set customer_id = $1 where customer_id = $2 and id in (select jsonb_array_elements_text($3)::uuid)', r.t::regclass) using v_removed.id, k.id, r.ids;
      end loop;
      update public.notifications set recipient_id = v_removed.id where recipient_role = 'customer' and recipient_id = k.id
        and id in (select jsonb_array_elements_text(coalesce(l.moved -> 'public.notifications', '[]'))::uuid);
      insert into public.saved_vehicles (customer_id, vehicle_id) select v_removed.id, x::uuid from jsonb_array_elements_text(coalesce(l.moved -> 'public.saved_vehicles', '[]')) x
        where exists (select 1 from public.vehicles v where v.id = x::uuid) on conflict do nothing;
      delete from public.saved_vehicles s where s.customer_id = k.id and l.moved -> 'public.saved_vehicles' ? s.vehicle_id::text and not (l.moved -> 'saved_before') ? s.vehicle_id::text;
    end if;
    -- what the customer sent while the two were joined stays with the login
    if v_login_record is not null and v_login_record <> k.id then
      update public.finance_enquiries set customer_id = v_login_record where customer_id = k.id and profile_id = l.profile_id and created_at > l.decided_at;
      update public.service_bookings set customer_id = v_login_record where customer_id = k.id and profile_id = l.profile_id and created_at > l.decided_at;
    end if;
    update public.profiles set customer_id = v_login_record where id = l.profile_id;

    -- one office record per number: a newer one, made while the two were joined, goes into the older one
    select c.id into v_twin from public.customers c where not c.is_account and c.id <> v_office and c.phone = (select phone from public.customers where id = v_office);
    if v_twin is not null then perform private.merge_customers(v_office, v_twin); end if;
    update public.customers set is_account = false where id = v_office;
    perform set_config('lw.system', 'off', true);
    insert into public.interactions (customer_id, type, text, by_name) values (v_office, 'note', 'Website login separated from the office record', private.actor_name());
  end if;

  update private.customer_login_decisions set undone_at = now() where id = l.id;
  perform private.log('took back a decision about a customer login:', (select full_name from public.profiles where id = l.profile_id));
end $$;

revoke all on function public.customer_login_list(), public.join_customer_login(uuid, uuid, text), public.mark_customer_login_different(uuid, uuid), public.undo_customer_login(uuid) from public, anon;
grant execute on function public.customer_login_list(), public.join_customer_login(uuid, uuid, text), public.mark_customer_login_different(uuid, uuid), public.undo_customer_login(uuid) to authenticated;

notify pgrst, 'reload schema';
commit;

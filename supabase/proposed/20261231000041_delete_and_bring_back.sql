-- =====================================================================
-- APPLIED to production on 30 December 2026 (UTC). Apply after 20261231000040_rc_names_and_delete.sql.
--
-- A Delete button for customers, sales, follow-up reminders, service bookings and messages.
--
--   * delete_item() takes the entry out of every list, count, report and reminder and keeps a full copy of it, with everything
--     that belongs to it, in deleted_items. restore_item() puts it back exactly as it was. What belongs to an entry is read from
--     the foreign keys of the database, so a table that is added later is not forgotten.
--   * Who may delete: customers, sales and service bookings the owner and the managers of the team; a reminder everybody who may
--     change it (also the employee it belongs to). The same people may bring it back.
--   * A customer with a sale stays until the sale is deleted. A website login is not deleted: it gets a new, empty customer
--     record the next time its owner sends a request.
--   * A deleted sale leaves the month's total, and comes back into it. The vehicle is offered again only when that is chosen.
--   * What comes back is not announced as new: no email, no WhatsApp message.
--   * Messages: everybody can delete the own ones. They are not kept.
--   * No existing row is changed by this file.
--
-- Rollback: supabase/proposed/rollback/20261231000041_delete_and_bring_back.sql
-- =====================================================================
begin;
set local lock_timeout = '5s';

create table public.deleted_items (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('customer', 'sale', 'follow_up', 'service_booking')),
  item_id uuid not null unique,                     -- the id it had, and gets again
  label text not null,
  employee_id uuid,                                 -- who looked after it: decides which managers see it here
  content jsonb not null,                           -- [{t: table, rows: [...]}], the entry itself first
  links jsonb not null default '[]'::jsonb,         -- [{t: table, c: column, v: value, ids: [...]}]: rows that pointed to it and stay
  vehicle_id uuid,                                  -- a sold vehicle that is offered again since then
  deleted_by uuid, deleted_by_name text not null, deleted_at timestamptz not null default now()
);
create index deleted_items_kind_idx on public.deleted_items (kind, deleted_at desc);
comment on table public.deleted_items is 'Entries taken out by staff, with everything that belongs to them. Read and written only by delete_item, restore_item and deleted_items_list.';
alter table public.deleted_items enable row level security;
revoke all on public.deleted_items from public, anon, authenticated;

/** May the signed-in person delete, and bring back, an entry that this employee looks after? */
create function private.may_delete(p_kind text, p_employee uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.is_owner() or case p_kind
    when 'follow_up' then private.is_staff() and private.can_see_employee(p_employee)
    when 'service_booking' then private.is_owner_or_manager() and (p_employee is null or private.can_see_employee(p_employee))
    else private.is_owner_or_manager() and private.can_see_employee(p_employee) end, false)
$$;

/** Everything that would disappear with these rows (content), and every row that only points to them (links). */
create function private.collect_rows(p_table regclass, p_rows jsonb, inout p_content jsonb, inout p_links jsonb)
language plpgsql stable security definer set search_path = '' as $$
declare k record; v_rows jsonb; v_link record;
begin
  p_content := p_content || jsonb_build_object('t', p_table::text, 'rows', p_rows);
  for k in select c.conrelid::regclass as t, c.confdeltype as what, a.attname as col, f.attname as key
           from pg_catalog.pg_constraint c
           join pg_catalog.pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
           join pg_catalog.pg_attribute f on f.attrelid = c.confrelid and f.attnum = c.confkey[1]
           where c.contype = 'f' and c.confrelid = p_table and cardinality(c.conkey) = 1 and c.confdeltype in ('c', 'n') order by c.oid loop
    if k.what = 'c' then
      execute format('select jsonb_agg(to_jsonb(x)) from %s x where x.%I::text in (select r ->> %L from jsonb_array_elements($1) r)', k.t, k.col, k.key) into v_rows using p_rows;
      if v_rows is not null then select * into p_content, p_links from private.collect_rows(k.t, v_rows, p_content, p_links); end if;
    else
      for v_link in execute format('select x.%1$I::text as v, jsonb_agg(x.id) as ids from %2$s x where x.%1$I::text in (select r ->> %3$L from jsonb_array_elements($1) r) group by 1', k.col, k.t, k.key) using p_rows loop
        p_links := p_links || jsonb_build_object('t', k.t::text, 'c', k.col, 'v', v_link.v, 'ids', v_link.ids);
      end loop;
    end if;
  end loop;
end $$;

/** Takes one entry out of the lists. p_available: a sold vehicle is offered again (only for a sale). */
create function public.delete_item(p_kind text, p_id uuid, p_available boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare
  c public.customers%rowtype; s public.sales%rowtype; f public.follow_ups%rowtype; b public.service_bookings%rowtype;
  v_table regclass; v_row jsonb; v_employee uuid; v_label text; v_content jsonb := '[]'; v_links jsonb := '[]'; v_sale text; v_vehicle uuid;
begin
  if p_kind = 'customer' then
    select * into c from public.customers where id = p_id for update;
    if found then v_table := 'public.customers'; v_row := to_jsonb(c); v_employee := c.employee_id; v_label := c.name || ' · ' || c.phone; end if;
  elsif p_kind = 'sale' then
    select * into s from public.sales where id = p_id for update;
    if found then v_table := 'public.sales'; v_row := to_jsonb(s); v_employee := s.employee_id; v_label := s.ref || ' · ' || s.title || ' · ₹' || s.price; end if;
  elsif p_kind = 'follow_up' then
    select * into f from public.follow_ups where id = p_id for update;
    if found then v_table := 'public.follow_ups'; v_row := to_jsonb(f); v_employee := f.employee_id;
      v_label := coalesce((select x.name from public.customers x where x.id = f.customer_id), '') || ' · ' || to_char(f.due_at at time zone 'Asia/Kolkata', 'DD Mon YYYY') || ' · ' || left(f.requirement, 80); end if;
  elsif p_kind = 'service_booking' then
    select * into b from public.service_bookings where id = p_id for update;
    if found then v_table := 'public.service_bookings'; v_row := to_jsonb(b); v_employee := b.employee_id; v_label := b.ref || ' · ' || b.name || ' · ' || left(coalesce(b.service_summary, ''), 80); end if;
  end if;
  if v_table is null or not private.may_delete(p_kind, v_employee) then raise exception 'This entry is not in your list' using errcode = '42501'; end if;
  if p_kind = 'customer' then
    select x.ref into v_sale from public.sales x where x.customer_id = p_id order by x.created_at desc limit 1;
    if v_sale is not null then raise exception 'This customer belongs to the sale %. Delete the sale first.', v_sale using errcode = '22023'; end if;
  end if;

  select * into v_content, v_links from private.collect_rows(v_table, jsonb_build_array(v_row), v_content, v_links);
  if p_kind = 'sale' then
    if s.status = 'recorded' and s.in_totals then perform private.sale_month_add(s.sale_date, -s.price, case when s.item_kind = 'vehicle' then -1 else 0 end); end if;
    if coalesce(p_available, false) and s.status = 'recorded' then
      update public.vehicles set status = 'available' where id = s.vehicle_id and status = 'sold' returning id into v_vehicle;
    end if;
  end if;
  insert into public.deleted_items (kind, item_id, label, employee_id, content, links, vehicle_id, deleted_by, deleted_by_name)
  values (p_kind, p_id, v_label, v_employee, v_content, v_links, v_vehicle, (select auth.uid()), private.actor_name());
  -- messages about it that have not gone out yet are not needed any more
  update public.automation_events set status = 'skipped', last_error = 'The entry was deleted' where status = 'pending'
    and entity_id::text in (select r ->> 'id' from jsonb_array_elements(v_content) t, jsonb_array_elements(t -> 'rows') r);
  perform set_config('lw.system', 'on', true); -- the login of a customer loses its link to the record
  execute format('delete from %s where id = $1', v_table) using p_id;
  perform set_config('lw.system', 'off', true);

  perform private.log(case p_kind when 'customer' then 'deleted the customer' when 'sale' then 'deleted the sale' when 'follow_up' then 'deleted the reminder' else 'deleted the service booking' end, v_label);
  if p_kind <> 'follow_up' and not private.is_owner() then
    perform private.notify('owner', null, case p_kind when 'customer' then 'Customer deleted' when 'sale' then 'Sale deleted' else 'Service booking deleted' end,
      left(v_label, 300) || ' · by ' || private.actor_name(), 'activity', case p_kind when 'customer' then '/app/owner/customers' when 'sale' then '/app/owner/sales' else '/app/owner/service' end);
  end if;
end $$;

/** Puts these rows back into one table. A row it pointed to that has gone in the meantime is left empty; p_first: the entry itself. */
create function private.put_back(p_table regclass, p_rows jsonb, p_first boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare k record; v_rows jsonb := p_rows; v_gone text[]; v_cols text;
begin
  for k in select a.attname as col, a.attnotnull as needed, c.confrelid::regclass as t, f.attname as key
           from pg_catalog.pg_constraint c
           join pg_catalog.pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
           join pg_catalog.pg_attribute f on f.attrelid = c.confrelid and f.attnum = c.confkey[1]
           where c.contype = 'f' and c.conrelid = p_table and cardinality(c.conkey) = 1 loop
    execute format('select array_agg(distinct r ->> %1$L) from jsonb_array_elements($1) r where r ->> %1$L is not null and not exists (select 1 from %2$s p where p.%3$I::text = r ->> %1$L)', k.col, k.t, k.key) into v_gone using v_rows;
    if v_gone is null then continue; end if;
    if k.needed and p_first then
      raise exception '%', case when k.t = 'public.customers'::regclass then 'Bring back the customer first' when k.t = 'public.employees'::regclass then 'The employee of this entry is not in the team any more' else 'Something this entry needs is not there any more' end using errcode = '22023';
    end if;
    select coalesce(jsonb_agg(case when r ->> k.col = any (v_gone) then r || jsonb_build_object(k.col, null) else r end), '[]') into v_rows
      from jsonb_array_elements(v_rows) r where not (k.needed and r ->> k.col is not null and r ->> k.col = any (v_gone));
  end loop;
  select string_agg(quote_ident(a.attname), ', ' order by a.attnum) into v_cols from pg_catalog.pg_attribute a
    where a.attrelid = p_table and a.attnum > 0 and not a.attisdropped and a.attgenerated = '' and (v_rows -> 0) ? a.attname;
  if v_cols is null then return; end if;
  execute format('insert into %1$s (%2$s) overriding system value select %2$s from jsonb_populate_recordset(null::%1$s, $1)', p_table, v_cols) || case when p_first then '' else ' on conflict do nothing' end using v_rows;
end $$;

create function public.restore_item(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare d public.deleted_items%rowtype; v_left jsonb; t jsonb; l jsonb; s public.sales%rowtype; v_ref text; v_first text; v_root jsonb; i integer;
begin
  select * into d from public.deleted_items where id = p_id for update;
  if not found or not private.may_delete(d.kind, d.employee_id) then raise exception 'This entry is not in your list' using errcode = '42501'; end if;
  v_root := d.content -> 0 -> 'rows' -> 0; v_first := d.content -> 0 ->> 't';
  if d.kind = 'sale' then
    s := jsonb_populate_record(null::public.sales, v_root);
    if s.status = 'recorded' and s.vehicle_id is not null then
      perform 1 from public.vehicles where id = s.vehicle_id for update;
      select x.ref into v_ref from public.sales x where x.vehicle_id = s.vehicle_id and x.status = 'recorded' limit 1;
      if v_ref is not null then raise exception 'This vehicle is already in the sales list as %', v_ref using errcode = '22023'; end if;
    end if;
  elsif d.kind = 'customer' then
    -- the login may have a newer record by now; the old one then comes back without the login
    if exists (select 1 from public.customers x where x.account_id = (v_root ->> 'account_id')::uuid) then v_root := v_root || '{"account_id": null, "is_account": false}'; end if;
    if not (v_root ->> 'is_account')::boolean and exists (select 1 from public.customers x where x.phone = v_root ->> 'phone' and not x.is_account) then
      raise exception 'There is a newer customer with this mobile number. Delete that one first.' using errcode = '22023';
    end if;
  end if;
  perform set_config('lw.restore', 'on', true); -- not a new entry: no message, no email
  perform set_config('lw.system', 'on', true);
  perform private.put_back(v_first::regclass, jsonb_build_array(v_root), true);
  v_left := d.content - 0;
  while jsonb_array_length(v_left) > 0 loop -- a table waits until every table it points to is back
    select x.n into i from (select ord::integer - 1 as n, e ->> 't' as t from jsonb_array_elements(v_left) with ordinality z (e, ord)) x
      where not exists (select 1 from pg_catalog.pg_constraint c join jsonb_array_elements(v_left) o on (o ->> 't')::regclass = c.confrelid
                        where c.contype = 'f' and c.conrelid = x.t::regclass and c.confrelid <> c.conrelid) order by x.n limit 1;
    i := coalesce(i, 0); t := v_left -> i; v_left := v_left - i;
    perform private.put_back((t ->> 't')::regclass, t -> 'rows', false);
  end loop;
  for l in select * from jsonb_array_elements(d.links) loop
    if l ->> 't' = 'public.profiles' and v_root ->> 'account_id' is null then continue; end if; -- the login has a newer record
    execute format('update %1$s x set %2$I = (jsonb_populate_record(null::%1$s, jsonb_build_object(%2$L, $1))).%2$I where x.id::text in (select jsonb_array_elements_text($2)) and x.%2$I is null', l ->> 't', l ->> 'c') using l ->> 'v', l -> 'ids';
  end loop;
  if d.kind = 'sale' and s.status = 'recorded' then
    if s.in_totals then perform private.sale_month_add(s.sale_date, s.price, case when s.item_kind = 'vehicle' then 1 else 0 end); end if;
    update public.vehicles set status = 'sold' where id = d.vehicle_id;
  end if;
  perform set_config('lw.system', 'off', true);
  perform set_config('lw.restore', '', true);
  delete from public.deleted_items where id = d.id;
  perform private.log(case d.kind when 'customer' then 'brought back the customer' when 'sale' then 'brought back the sale' when 'follow_up' then 'brought back the reminder' else 'brought back the service booking' end, d.label);
end $$;

create function public.deleted_items_list(p_kind text) returns table (id uuid, label text, deleted_by_name text, deleted_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select d.id, d.label, d.deleted_by_name, d.deleted_at from public.deleted_items d
  where d.kind = p_kind and private.may_delete(d.kind, d.employee_id) order by d.deleted_at desc limit 300
$$;

do $$ declare f text; begin
  foreach f in array array['private.may_delete(text,uuid)', 'private.collect_rows(regclass,jsonb,jsonb,jsonb)', 'private.put_back(regclass,jsonb,boolean)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['public.delete_item(text,uuid,boolean)', 'public.restore_item(uuid)', 'public.deleted_items_list(text)'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- ---------------------------------------------------------------- what comes back is not announced as new
drop trigger automation_finance_applications on public.finance_applications;
create trigger automation_finance_applications after insert or update of status on public.finance_applications for each row
  when (coalesce(current_setting('lw.restore', true), '') <> 'on') execute function private.automation_capture();
drop trigger whatsapp_finance_new on public.finance_applications;
create trigger whatsapp_finance_new after insert on public.finance_applications for each row
  when (coalesce(current_setting('lw.restore', true), '') <> 'on') execute function private.queue_whatsapp('finance');
drop trigger automation_finance_enquiries on public.finance_enquiries;
create trigger automation_finance_enquiries after insert or update of status, employee_id on public.finance_enquiries for each row
  when (coalesce(current_setting('lw.restore', true), '') <> 'on') execute function private.automation_capture();
drop trigger automation_finance_assignments on public.finance_enquiry_assignments;
create trigger automation_finance_assignments after insert or update of active on public.finance_enquiry_assignments for each row
  when (coalesce(current_setting('lw.restore', true), '') <> 'on') execute function private.automation_capture();
drop trigger automation_finance_documents on public.finance_enquiry_documents;
create trigger automation_finance_documents after insert or update of status on public.finance_enquiry_documents for each row
  when (coalesce(current_setting('lw.restore', true), '') <> 'on') execute function private.automation_capture();
drop trigger automation_gold_leads on public.gold_leads;
create trigger automation_gold_leads after insert on public.gold_leads for each row
  when (coalesce(current_setting('lw.restore', true), '') <> 'on') execute function private.automation_capture();
drop trigger whatsapp_gold on public.gold_leads;
create trigger whatsapp_gold after insert on public.gold_leads for each row
  when (coalesce(current_setting('lw.restore', true), '') <> 'on') execute function private.queue_whatsapp('gold');
drop trigger service_bookings_after_insert on public.service_bookings;
create trigger service_bookings_after_insert after insert on public.service_bookings for each row
  when (coalesce(current_setting('lw.restore', true), '') <> 'on') execute function private.on_service_booking_change();
drop trigger whatsapp_service on public.service_bookings;
create trigger whatsapp_service after insert on public.service_bookings for each row
  when (coalesce(current_setting('lw.restore', true), '') <> 'on') execute function private.queue_whatsapp('service');

-- ---------------------------------------------------------------- messages: everybody deletes the own ones
grant delete on public.notifications to authenticated;
create policy "delete own notifications" on public.notifications for delete to authenticated using (
  recipient_role = (select private.my_profile_role()) and (recipient_id = (select private.my_recipient_id()) or (recipient_id is null and recipient_role = 'owner')));

notify pgrst, 'reload schema';
commit;

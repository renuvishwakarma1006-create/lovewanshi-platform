-- =====================================================================
-- APPLIED to the live database on 29 December 2026. Guide: docs/OFFICE_FEATURES.md
--
-- Customer details, customers editing their own requests, and handing clients to another employee.
--
--   * customers gets seven new boxes, all empty at first: father's name, house/landmark, village,
--     tehsil, district, state and PIN code. enquiries gets one: the date the customer promised.
--   * public.save_my_details(): a signed-in customer fills in their own name and address.
--   * public.edit_my_request() / public.cancel_my_request(): a signed-in customer corrects or takes back
--     their own request while the office has not finished it. Who it belongs to can never be changed.
--   * public.move_clients(): the owner, or a manager inside the own team, hands clients and their open
--     work to another employee in one step.
--   * Existing rows: none is changed. No table is added. No access policy is added or changed.
--
-- Independent of the other proposed files.
-- Rollback: supabase/proposed/rollback/20261228000030_customer_details.sql
-- =====================================================================
begin;
set local lock_timeout = '5s';

alter table public.customers
  add column father_name text constraint customers_father_name_len check (char_length(father_name) <= 100),
  add column address text constraint customers_address_len check (char_length(address) <= 200),
  add column village text constraint customers_village_len check (char_length(village) <= 80),
  add column tehsil text constraint customers_tehsil_len check (char_length(tehsil) <= 80),
  add column district text constraint customers_district_len check (char_length(district) <= 80),
  add column state text constraint customers_state_len check (char_length(state) <= 60),
  add column pincode text constraint customers_pincode_format check (pincode ~ '^[1-9][0-9]{5}$');
alter table public.enquiries
  add column promised_on date constraint enquiries_promised_on_sane check (promised_on between date '2020-01-01' and date '2100-01-01');
comment on column public.enquiries.promised_on is 'The date the customer said they will come, decide or pay';

/** Text from a form: spaces tidied, cut to the length of the box, empty becomes null. */
create function private.tidy(p text, p_max int) returns text
language sql immutable set search_path = '' as $$
  select nullif(left(trim(regexp_replace(coalesce(p, ''), '[[:space:]]+', ' ', 'g')), p_max), '')
$$;
revoke all on function private.tidy(text, int) from public, anon, authenticated;

/** A whole amount from a form, or an error in plain words. */
create function private.form_amount(p text, p_what text, p_max numeric) returns numeric
language plpgsql immutable set search_path = '' as $$
begin
  if coalesce(trim(p), '') !~ '^[0-9]{1,12}(\.[0-9]{1,2})?$' or p::numeric <= 0 or p::numeric > p_max then
    raise exception 'Enter a valid %', p_what using errcode = '22023';
  end if;
  return p::numeric;
end $$;
revoke all on function private.form_amount(text, text, numeric) from public, anon, authenticated;

-- ---------------------------------------------------------------- the customer's own details
create function public.save_my_details(p jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles;
  v_id uuid := private.my_customer_id();
  v_name text := private.tidy(p->>'name', 100);
  v_pin text := nullif(regexp_replace(coalesce(p->>'pincode', ''), '\s', '', 'g'), '');
begin
  select * into me from public.profiles where id = (select auth.uid()) and role = 'customer' and is_active;
  if not found then raise exception 'Only a customer account can save this' using errcode = '42501'; end if;
  if char_length(coalesce(v_name, '')) < 2 then raise exception 'Enter your full name' using errcode = '22023'; end if;
  if v_pin is not null and v_pin !~ '^[1-9][0-9]{5}$' then raise exception 'Enter a valid 6-digit PIN code, or leave it empty' using errcode = '22023'; end if;
  if v_id is null then
    if coalesce(me.phone, '') !~ '^[6-9][0-9]{9}$' then raise exception 'First add your 10-digit mobile number above and save it' using errcode = '22023'; end if;
    -- a number that is already in the office records is never attached to an account from here
    if exists (select 1 from public.customers where phone = me.phone) then
      raise exception 'Please send us an enquiry or call us first. After that you can save your address here.' using errcode = '22023';
    end if;
    v_id := (private.ensure_customer(v_name, me.phone, private.tidy(p->>'village', 80), null)).id;
  end if;
  perform set_config('lw.system', 'on', true);
  update public.customers set name = v_name, father_name = private.tidy(p->>'father_name', 100), address = private.tidy(p->>'address', 200),
    village = private.tidy(p->>'village', 80), tehsil = private.tidy(p->>'tehsil', 80), district = private.tidy(p->>'district', 80),
    state = private.tidy(p->>'state', 60), pincode = v_pin
  where id = v_id;
  perform set_config('lw.system', 'off', true);
  insert into public.interactions (customer_id, type, text, by_name) values (v_id, 'note', 'Customer updated their own details', v_name);
end $$;

-- ---------------------------------------------------------------- the customer's own requests
/** Tells the employee who looks after the request (or the owner) that the customer changed it. */
create function private.request_changed(p_customer uuid, p_employee uuid, p_ref text, p_what text, p_kind public.notification_kind, p_emp_link text, p_owner_link text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_name text := (select name from public.customers where id = p_customer);
begin
  insert into public.interactions (customer_id, type, text, by_name) values (p_customer, 'note', 'Customer ' || p_what || ' ' || p_ref, coalesce(v_name, 'Customer'));
  if p_employee is not null then perform private.notify('employee', p_employee, 'Customer ' || p_what || ' a request', p_ref || ' · ' || coalesce(v_name, ''), p_kind, p_emp_link); end if;
  perform private.notify('owner', null, 'Customer ' || p_what || ' a request', p_ref || ' · ' || coalesce(v_name, ''), p_kind, p_owner_link);
end $$;
revoke all on function private.request_changed(uuid, uuid, text, text, public.notification_kind, text, text) from public, anon, authenticated;

create function public.edit_my_request(p_kind text, p_id uuid, p jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.my_customer_id();
  c_done constant text := 'The office is already working on this request. Please call us to change it.';
  e public.enquiries; f public.finance_enquiries; b public.service_bookings; g public.gold_leads; s public.spare_part_enquiries; r public.reviews;
  v_text text; v_price numeric; v_loan numeric; v_date date; v_num int;
begin
  if me is null then raise exception 'Please sign in with your customer account' using errcode = '42501'; end if;

  if p_kind = 'enquiry' then
    select * into e from public.enquiries where id = p_id and customer_id = me for update;
    if not found then raise exception 'Request not found' using errcode = '42501'; end if;
    if e.status in ('converted', 'lost') then raise exception '%', c_done using errcode = '22023'; end if;
    v_text := left(trim(coalesce(p->>'message', '')), 2000);
    if char_length(v_text) < 2 then raise exception 'Write what you need' using errcode = '22023'; end if;
    update public.enquiries set message = v_text,
      budget = case when nullif(trim(p->>'budget'), '') is null then null else private.form_amount(p->>'budget', 'budget', 999999999)::int end
    where id = e.id;
    perform private.request_changed(me, e.employee_id, e.ref, 'changed', 'enquiry', '/app/employee/enquiries', '/app/owner/enquiries');

  elsif p_kind = 'finance' then
    select * into f from public.finance_enquiries where id = p_id and customer_id = me for update;
    if not found then raise exception 'Request not found' using errcode = '42501'; end if;
    if f.status not in ('new', 'under-review') or exists (select 1 from public.finance_enquiry_assignments a where a.enquiry_id = f.id and a.active) then
      raise exception '%', c_done using errcode = '22023';
    end if;
    v_price := private.form_amount(p->>'vehicle_price', 'vehicle price', 1000000000);
    v_loan := private.form_amount(p->>'loan_amount', 'finance amount', 1000000000);
    if v_loan > v_price then raise exception 'Finance amount cannot be more than the vehicle price' using errcode = '22023'; end if;
    v_text := private.tidy(p->>'vehicle_description', 200);
    if char_length(coalesce(v_text, '')) < 2 then raise exception 'Enter the vehicle brand and model' using errcode = '22023'; end if;
    if coalesce(p->>'employment_type', '') not in ('farmer', 'salaried', 'self-employed', 'business', 'transporter', 'contractor', 'other') then
      raise exception 'Choose your employment or business type' using errcode = '22023';
    end if;
    if char_length(coalesce(private.tidy(p->>'city', 80), '')) < 2 then raise exception 'Enter your city' using errcode = '22023'; end if;
    perform set_config('lw.system', 'on', true);
    update public.finance_enquiries set vehicle_description = v_text, vehicle_price = v_price, loan_amount = v_loan, employment_type = p->>'employment_type',
      city = private.tidy(p->>'city', 80), requirements = nullif(left(trim(coalesce(p->>'requirements', '')), 2000), '')
    where id = f.id;
    perform set_config('lw.system', 'off', true);
    insert into public.finance_enquiry_status_history (enquiry_id, note, actor, actor_role) values (f.id, 'Customer corrected the request', private.actor_name(), 'customer');
    perform private.request_changed(me, f.employee_id, f.ref, 'changed', 'finance', '/app/employee/finance-leads/' || f.id, '/app/owner/finance/enquiries/' || f.id);

  elsif p_kind = 'service' then
    select * into b from public.service_bookings where id = p_id and customer_id = me for update;
    if not found then raise exception 'Request not found' using errcode = '42501'; end if;
    if b.status not in ('new', 'under-review') then raise exception '%', c_done using errcode = '22023'; end if;
    begin v_date := (p->>'preferred_date')::date; exception when others then v_date := null; end;
    if v_date is null or (v_date is distinct from b.preferred_date and v_date < (now() at time zone 'Asia/Kolkata')::date) then
      raise exception 'Choose a preferred date from today onwards' using errcode = '22023';
    end if;
    if v_date > current_date + 120 then raise exception 'Choose a date within the next 4 months' using errcode = '22023'; end if;
    if nullif(p->>'preferred_time', '') is not null and (p->>'preferred_time') not in ('morning', 'afternoon', 'evening') then raise exception 'Choose a time' using errcode = '22023'; end if;
    update public.service_bookings set preferred_date = v_date, preferred_time = nullif(p->>'preferred_time', ''), problem = left(trim(coalesce(p->>'problem', '')), 2000),
      registration_no = nullif(left(upper(regexp_replace(coalesce(p->>'registration_no', ''), '[^A-Za-z0-9 -]', '', 'g')), 20), '')
    where id = b.id;
    insert into public.service_booking_events (booking_id, note, actor) values (b.id, 'Customer changed the booking', private.actor_name());
    perform private.request_changed(me, b.employee_id, b.ref, 'changed', 'service', '/app/employee/service-leads/' || b.id, '/app/owner/service-centre/bookings/' || b.id);

  elsif p_kind = 'gold' then
    select * into g from public.gold_leads where id = p_id and customer_id = me for update;
    if not found then raise exception 'Request not found' using errcode = '42501'; end if;
    if g.status <> 'new' then raise exception '%', c_done using errcode = '22023'; end if;
    update public.gold_leads set gold_grams = private.form_amount(p->>'gold_grams', 'gold weight', 100000), loan_amount = private.form_amount(p->>'loan_amount', 'loan amount', 999999999)::int
    where id = g.id;
    perform private.request_changed(me, g.employee_id, g.ref, 'changed', 'finance', '/app/employee/customers', '/app/owner/gold');

  elsif p_kind = 'part' then
    select * into s from public.spare_part_enquiries where id = p_id and customer_id = me for update;
    if not found then raise exception 'Request not found' using errcode = '42501'; end if;
    if s.status <> 'new' then raise exception '%', c_done using errcode = '22023'; end if;
    v_num := private.form_amount(p->>'quantity', 'quantity', 999)::int;
    if v_num < 1 then raise exception 'Enter a valid quantity' using errcode = '22023'; end if;
    update public.spare_part_enquiries set quantity = v_num, message = nullif(left(trim(coalesce(p->>'message', '')), 1000), '') where id = s.id;
    perform private.request_changed(me, s.employee_id, s.ref, 'changed', 'enquiry', '/app/employee/service-leads', '/app/owner/service-centre?tab=enquiries');

  elsif p_kind = 'review' then
    select * into r from public.reviews where id = p_id and customer_id = me for update;
    if not found then raise exception 'Request not found' using errcode = '42501'; end if;
    v_text := left(trim(coalesce(p->>'text', '')), 2000);
    if char_length(v_text) < 15 then raise exception 'Please write at least 15 characters' using errcode = '22023'; end if;
    if coalesce(p->>'rating', '') !~ '^[1-5]$' then raise exception 'Choose a star rating' using errcode = '22023'; end if;
    -- a changed review is checked again before it is shown on the website
    update public.reviews set text = v_text, rating = (p->>'rating')::smallint, status = 'pending' where id = r.id;
    perform private.notify('owner', null, 'Customer changed a review', r.name || ' · ' || (p->>'rating') || '★ — awaiting moderation.', 'feedback', '/app/owner/reviews');

  else
    raise exception 'Unknown request' using errcode = '22023';
  end if;
end $$;

create function public.cancel_my_request(p_kind text, p_id uuid, p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.my_customer_id();
  c_done constant text := 'The office is already working on this request. Please call us to cancel it.';
  v_why text := coalesce(private.tidy(p_reason, 300), 'No reason given');
  e public.enquiries; f public.finance_enquiries; b public.service_bookings; g public.gold_leads; s public.spare_part_enquiries;
begin
  if me is null then raise exception 'Please sign in with your customer account' using errcode = '42501'; end if;

  if p_kind = 'enquiry' then
    select * into e from public.enquiries where id = p_id and customer_id = me for update;
    if not found then raise exception 'Request not found' using errcode = '42501'; end if;
    if e.status in ('converted', 'lost') then raise exception '%', c_done using errcode = '22023'; end if;
    update public.enquiries set status = 'lost' where id = e.id;
    perform private.request_changed(me, e.employee_id, e.ref || ' (' || v_why || ')', 'cancelled', 'enquiry', '/app/employee/enquiries', '/app/owner/enquiries');

  elsif p_kind = 'finance' then
    select * into f from public.finance_enquiries where id = p_id and customer_id = me for update;
    if not found then raise exception 'Request not found' using errcode = '42501'; end if;
    if f.status not in ('new', 'under-review', 'contacted') or exists (select 1 from public.finance_enquiry_assignments a where a.enquiry_id = f.id and a.active) then
      raise exception '%', c_done using errcode = '22023';
    end if;
    perform set_config('lw.system', 'on', true);
    update public.finance_enquiries set status = 'closed' where id = f.id;
    perform set_config('lw.system', 'off', true);
    insert into public.finance_enquiry_status_history (enquiry_id, from_status, to_status, note, actor, actor_role)
    values (f.id, f.status, 'closed', 'Cancelled by the customer: ' || v_why, private.actor_name(), 'customer');
    perform private.request_changed(me, f.employee_id, f.ref || ' (' || v_why || ')', 'cancelled', 'finance', '/app/employee/finance-leads/' || f.id, '/app/owner/finance/enquiries/' || f.id);

  elsif p_kind = 'service' then
    select * into b from public.service_bookings where id = p_id and customer_id = me for update;
    if not found then raise exception 'Request not found' using errcode = '42501'; end if;
    if b.status not in ('new', 'under-review', 'confirmed') then raise exception '%', c_done using errcode = '22023'; end if;
    update public.service_bookings set status = 'cancelled', cancelled_reason = 'Cancelled by the customer: ' || v_why where id = b.id;
    perform private.request_changed(me, b.employee_id, b.ref || ' (' || v_why || ')', 'cancelled', 'service', '/app/employee/service-leads/' || b.id, '/app/owner/service-centre/bookings/' || b.id);

  elsif p_kind = 'gold' then
    select * into g from public.gold_leads where id = p_id and customer_id = me for update;
    if not found then raise exception 'Request not found' using errcode = '42501'; end if;
    if g.status not in ('new', 'contacted') then raise exception '%', c_done using errcode = '22023'; end if;
    update public.gold_leads set status = 'closed' where id = g.id;
    perform private.request_changed(me, g.employee_id, g.ref || ' (' || v_why || ')', 'cancelled', 'finance', '/app/employee/customers', '/app/owner/gold');

  elsif p_kind = 'part' then
    select * into s from public.spare_part_enquiries where id = p_id and customer_id = me for update;
    if not found then raise exception 'Request not found' using errcode = '42501'; end if;
    if s.status = 'closed' then raise exception '%', c_done using errcode = '22023'; end if;
    update public.spare_part_enquiries set status = 'closed' where id = s.id;
    perform private.request_changed(me, s.employee_id, s.ref || ' (' || v_why || ')', 'cancelled', 'enquiry', '/app/employee/service-leads', '/app/owner/service-centre?tab=enquiries');

  elsif p_kind = 'review' then
    -- the customer's own words: taking them back removes them from the website
    delete from public.reviews where id = p_id and customer_id = me;
    if not found then raise exception 'Request not found' using errcode = '42501'; end if;

  else
    raise exception 'Unknown request' using errcode = '22023';
  end if;
end $$;

-- ---------------------------------------------------------------- handing clients to another employee
/**
 * One client (p_customer) or every client and open request of one employee (p_from) goes to p_to.
 * Finished requests stay with the person who did them, so past performance does not change.
 */
create function public.move_clients(p_to uuid, p_customer uuid default null, p_from uuid default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_from uuid; v_mgr uuid; v_name text; n int; v_what text;
begin
  if not private.is_owner_or_manager() then raise exception 'Only the owner or a manager can move clients' using errcode = '42501'; end if;
  if (p_customer is null) = (p_from is null) then raise exception 'Choose one client, or one employee' using errcode = '22023'; end if;
  select manager_id, name into v_mgr, v_name from public.employees where id = p_to and status <> 'inactive';
  if not found or not private.can_see_employee(p_to) then raise exception 'Choose an employee who is working now' using errcode = '22023'; end if;
  if p_customer is not null then
    select employee_id, name into v_from, v_what from public.customers where id = p_customer for update;
    if not found or not private.can_see_customer(p_customer) then raise exception 'This client is not in your team' using errcode = '42501'; end if;
  else
    v_from := p_from;
    select name into v_what from public.employees where id = p_from;
    if not found or not private.can_see_employee(p_from) then raise exception 'This employee is not in your team' using errcode = '42501'; end if;
  end if;
  if v_from = p_to then return 0; end if;

  perform set_config('lw.system', 'on', true);
  update public.customers set employee_id = p_to where case when p_customer is not null then id = p_customer else employee_id = v_from end;
  get diagnostics n = row_count;
  update public.enquiries set employee_id = p_to, manager_id = v_mgr where status not in ('converted', 'lost')
    and case when p_customer is not null then customer_id = p_customer and (employee_id is null or employee_id = v_from) else employee_id = v_from end;
  update public.follow_ups set employee_id = p_to where status <> 'completed' and employee_id = v_from and (p_customer is null or customer_id = p_customer);
  update public.finance_enquiries set employee_id = p_to where status not in ('rejected', 'disbursed', 'closed')
    and case when p_customer is not null then customer_id = p_customer and (employee_id is null or employee_id = v_from) else employee_id = v_from end;
  update public.service_bookings set employee_id = p_to where status not in ('completed', 'cancelled')
    and case when p_customer is not null then customer_id = p_customer and (employee_id is null or employee_id = v_from) else employee_id = v_from end;
  update public.gold_leads set employee_id = p_to where status not in ('disbursed', 'closed')
    and case when p_customer is not null then customer_id = p_customer and (employee_id is null or employee_id = v_from) else employee_id = v_from end;
  update public.spare_part_enquiries set employee_id = p_to where status not in ('unavailable', 'closed')
    and case when p_customer is not null then customer_id = p_customer and (employee_id is null or employee_id = v_from) else employee_id = v_from end;
  perform set_config('lw.system', 'off', true);

  perform private.notify('employee', p_to, case when p_customer is not null then 'New client for you' else 'New clients for you' end,
    case when p_customer is not null then v_what else n || ' clients of ' || v_what end, 'enquiry', '/app/employee/customers');
  perform private.log('moved ' || case when p_customer is not null then 'client ' || v_what else n || ' clients of ' || v_what end || ' to', v_name);
  return n;
end $$;

revoke all on function public.save_my_details(jsonb), public.edit_my_request(text, uuid, jsonb), public.cancel_my_request(text, uuid, text), public.move_clients(uuid, uuid, uuid) from public, anon;
grant execute on function public.save_my_details(jsonb), public.edit_my_request(text, uuid, jsonb), public.cancel_my_request(text, uuid, text), public.move_clients(uuid, uuid, uuid) to authenticated;

notify pgrst, 'reload schema';
commit;

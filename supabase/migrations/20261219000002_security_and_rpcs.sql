-- =====================================================================
-- Row-level security, role helpers, signup trigger and public RPCs.
-- Mirrors the Phase 1 rule in src/components/dashboard/useScope.ts:
--   owner → everything · manager → own team · employee → own records
--   bank → own applications · customer → own records
-- =====================================================================

create schema if not exists private;
grant usage on schema private to anon, authenticated;

-- ---------- Role helpers (security definer, not exposed through the API) ----------
create or replace function private.my_profile_role() returns public.app_role
language sql stable security definer set search_path = '' as $$
  select p.role from public.profiles p where p.id = (select auth.uid())
$$;

create or replace function private.is_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select p.role = 'owner' from public.profiles p where p.id = (select auth.uid())), false)
$$;

create or replace function private.my_manager_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select p.manager_id from public.profiles p where p.id = (select auth.uid()) and p.role = 'manager'
$$;

create or replace function private.my_employee_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select p.employee_id from public.profiles p where p.id = (select auth.uid()) and p.role = 'employee'
$$;

create or replace function private.my_bank_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select p.bank_id from public.profiles p where p.id = (select auth.uid()) and p.role = 'bank'
$$;

create or replace function private.my_customer_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select p.customer_id from public.profiles p where p.id = (select auth.uid()) and p.role = 'customer'
$$;

-- The id a notification is addressed to, for the signed-in user
create or replace function private.my_recipient_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select case p.role when 'manager' then p.manager_id when 'employee' then p.employee_id
                     when 'bank' then p.bank_id when 'customer' then p.customer_id end
  from public.profiles p where p.id = (select auth.uid())
$$;

-- Can the signed-in staff member see work owned by this employee?
create or replace function private.can_see_employee(eid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select eid is not null and exists (
    select 1 from public.profiles p
    left join public.employees e on e.id = eid
    where p.id = (select auth.uid())
      and (p.role = 'owner'
        or (p.role = 'employee' and p.employee_id = eid)
        or (p.role = 'manager' and e.manager_id = p.manager_id))
  )
$$;

create or replace function private.can_see_customer(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_owner()
      or cid = private.my_customer_id()
      or exists (select 1 from public.customers c where c.id = cid and private.can_see_employee(c.employee_id))
$$;

create or replace function private.can_see_finance(app uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.finance_applications f
    where f.id = app
      and (private.is_owner()
        or f.bank_id = private.my_bank_id()
        or f.customer_id = private.my_customer_id()
        or private.can_see_employee(f.employee_id))
  )
$$;

create or replace function private.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select p.role in ('owner', 'manager', 'employee') from public.profiles p where p.id = (select auth.uid())), false)
$$;

grant execute on all functions in schema private to anon, authenticated;

-- ---------- Enable RLS everywhere ----------
alter table public.managers enable row level security;
alter table public.employees enable row level security;
alter table public.banks enable row level security;
alter table public.customers enable row level security;
alter table public.profiles enable row level security;
alter table public.vehicles enable row level security;
alter table public.saved_vehicles enable row level security;
alter table public.enquiries enable row level security;
alter table public.follow_ups enable row level security;
alter table public.negotiation_notes enable row level security;
alter table public.interactions enable row level security;
alter table public.finance_applications enable row level security;
alter table public.finance_documents enable row level security;
alter table public.finance_status_history enable row level security;
alter table public.finance_notes enable row level security;
alter table public.service_requests enable row level security;
alter table public.gold_leads enable row level security;
alter table public.reviews enable row level security;
alter table public.notifications enable row level security;
alter table public.activity_logs enable row level security;
alter table public.employee_monthly_metrics enable row level security;
alter table public.employee_daily_activity enable row level security;
alter table public.business_monthly enable row level security;
alter table public.settings enable row level security;

-- ---------- Public catalogue ----------
create policy "vehicles readable by everyone" on public.vehicles for select to anon, authenticated using (true);
create policy "owner manages vehicles" on public.vehicles for all to authenticated using ((select private.is_owner())) with check ((select private.is_owner()));

create policy "banks readable by everyone" on public.banks for select to anon, authenticated using (true);
create policy "owner manages banks" on public.banks for all to authenticated using ((select private.is_owner())) with check ((select private.is_owner()));

create policy "settings readable by everyone" on public.settings for select to anon, authenticated using (true);
create policy "owner updates settings" on public.settings for update to authenticated using ((select private.is_owner())) with check ((select private.is_owner()));

create policy "approved reviews are public" on public.reviews for select to anon, authenticated
  using (status = 'approved' or (select private.is_owner()) or (customer_id is not null and customer_id = (select private.my_customer_id())));
create policy "owner moderates reviews" on public.reviews for update to authenticated using ((select private.is_owner())) with check ((select private.is_owner()));
create policy "owner deletes reviews" on public.reviews for delete to authenticated using ((select private.is_owner()));

-- ---------- Team ----------
create policy "managers visible to owner, self and own team" on public.managers for select to authenticated using (
  (select private.is_owner()) or id = (select private.my_manager_id())
  or id = (select e.manager_id from public.employees e where e.id = (select private.my_employee_id()))
);
create policy "owner manages managers" on public.managers for all to authenticated using ((select private.is_owner())) with check ((select private.is_owner()));

create policy "employees visible by scope" on public.employees for select to authenticated using (
  (select private.can_see_employee(id))
  or id = (select c.employee_id from public.customers c where c.id = (select private.my_customer_id()))
);
create policy "owner manages employees" on public.employees for all to authenticated using ((select private.is_owner())) with check ((select private.is_owner()));
create policy "manager adds to own team" on public.employees for insert to authenticated with check (manager_id = (select private.my_manager_id()));
create policy "manager updates own team" on public.employees for update to authenticated
  using (manager_id = (select private.my_manager_id())) with check (manager_id = (select private.my_manager_id()));

-- ---------- Customers & profiles ----------
create policy "customers visible by scope" on public.customers for select to authenticated using ((select private.can_see_customer(id)));
create policy "staff create customers" on public.customers for insert to authenticated with check ((select private.is_staff()));
create policy "staff and self update customers" on public.customers for update to authenticated
  using ((select private.can_see_customer(id))) with check ((select private.can_see_customer(id)));
create policy "owner deletes customers" on public.customers for delete to authenticated using ((select private.is_owner()));

create policy "profile visible to self and owner" on public.profiles for select to authenticated using (id = (select auth.uid()) or (select private.is_owner()));
create policy "profile updated by self or owner" on public.profiles for update to authenticated
  using (id = (select auth.uid()) or (select private.is_owner())) with check (id = (select auth.uid()) or (select private.is_owner()));

-- Only the owner may change roles or record links
create or replace function private.guard_profile_update() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- server-side contexts (SQL editor, service role, migrations) have no signed-in user
  if (select auth.uid()) is null then return new; end if;
  if not private.is_owner() and (
       new.role is distinct from old.role or new.manager_id is distinct from old.manager_id
    or new.employee_id is distinct from old.employee_id or new.bank_id is distinct from old.bank_id
    or new.customer_id is distinct from old.customer_id) then
    raise exception 'Only the owner can change roles or account links';
  end if;
  return new;
end $$;
create trigger profiles_guard before update on public.profiles for each row execute function private.guard_profile_update();

create policy "customer manages own saved vehicles" on public.saved_vehicles for all to authenticated
  using (customer_id = (select private.my_customer_id())) with check (customer_id = (select private.my_customer_id()));
create policy "owner sees saved vehicles" on public.saved_vehicles for select to authenticated using ((select private.is_owner()));

-- ---------- CRM ----------
create policy "enquiries visible by scope" on public.enquiries for select to authenticated using (
  (select private.is_owner()) or (select private.can_see_employee(employee_id))
  or manager_id = (select private.my_manager_id()) or customer_id = (select private.my_customer_id())
);
create policy "staff create enquiries" on public.enquiries for insert to authenticated with check ((select private.is_staff()));
create policy "staff update enquiries in scope" on public.enquiries for update to authenticated
  using ((select private.is_owner()) or (select private.can_see_employee(employee_id)) or manager_id = (select private.my_manager_id()))
  with check ((select private.is_owner()) or (select private.can_see_employee(employee_id)) or manager_id = (select private.my_manager_id()));
create policy "owner deletes enquiries" on public.enquiries for delete to authenticated using ((select private.is_owner()));

create policy "follow-ups visible by scope" on public.follow_ups for select to authenticated using ((select private.can_see_employee(employee_id)));
create policy "follow-ups created in scope" on public.follow_ups for insert to authenticated with check ((select private.can_see_employee(employee_id)));
create policy "follow-ups updated in scope" on public.follow_ups for update to authenticated
  using ((select private.can_see_employee(employee_id))) with check ((select private.can_see_employee(employee_id)));
create policy "owner deletes follow-ups" on public.follow_ups for delete to authenticated using ((select private.is_owner()));

create policy "notes visible with follow-up" on public.negotiation_notes for select to authenticated
  using (exists (select 1 from public.follow_ups f where f.id = follow_up_id and private.can_see_employee(f.employee_id)));
create policy "notes added with follow-up" on public.negotiation_notes for insert to authenticated
  with check (exists (select 1 from public.follow_ups f where f.id = follow_up_id and private.can_see_employee(f.employee_id)));

create policy "interactions visible with customer" on public.interactions for select to authenticated using ((select private.can_see_customer(customer_id)));
create policy "staff log interactions" on public.interactions for insert to authenticated
  with check ((select private.is_staff()) and (select private.can_see_customer(customer_id)));

-- ---------- Finance ----------
create policy "finance visible by scope" on public.finance_applications for select to authenticated using (
  (select private.is_owner()) or bank_id = (select private.my_bank_id())
  or customer_id = (select private.my_customer_id()) or (select private.can_see_employee(employee_id))
);
create policy "staff create finance applications" on public.finance_applications for insert to authenticated with check ((select private.is_staff()));
create policy "owner and assigned bank update finance" on public.finance_applications for update to authenticated
  using ((select private.is_owner()) or bank_id = (select private.my_bank_id()))
  with check ((select private.is_owner()) or bank_id = (select private.my_bank_id()));

create policy "documents visible with application" on public.finance_documents for select to authenticated using ((select private.can_see_finance(application_id)));
create policy "documents updated by staff or bank" on public.finance_documents for update to authenticated
  using ((select private.can_see_finance(application_id)) and (select private.my_customer_id()) is null)
  with check ((select private.can_see_finance(application_id)) and (select private.my_customer_id()) is null);
create policy "documents added by staff or bank" on public.finance_documents for insert to authenticated
  with check ((select private.can_see_finance(application_id)) and (select private.my_customer_id()) is null);

create policy "history visible with application" on public.finance_status_history for select to authenticated using ((select private.can_see_finance(application_id)));

create policy "finance notes visible with application" on public.finance_notes for select to authenticated using ((select private.can_see_finance(application_id)));
create policy "finance notes added by staff or bank" on public.finance_notes for insert to authenticated
  with check ((select private.can_see_finance(application_id)) and (select private.my_customer_id()) is null);

-- ---------- Service & gold ----------
create policy "service visible by scope" on public.service_requests for select to authenticated
  using ((select private.can_see_employee(employee_id)) or customer_id = (select private.my_customer_id()) or (select private.is_owner()));
create policy "staff create service requests" on public.service_requests for insert to authenticated with check ((select private.is_staff()));
create policy "staff update service in scope" on public.service_requests for update to authenticated
  using ((select private.is_owner()) or (select private.can_see_employee(employee_id)))
  with check ((select private.is_owner()) or (select private.can_see_employee(employee_id)));

create policy "gold visible by scope" on public.gold_leads for select to authenticated
  using ((select private.is_owner()) or (select private.can_see_employee(employee_id)) or customer_id = (select private.my_customer_id()));
create policy "staff update gold in scope" on public.gold_leads for update to authenticated
  using ((select private.is_owner()) or (select private.can_see_employee(employee_id)))
  with check ((select private.is_owner()) or (select private.can_see_employee(employee_id)));

-- ---------- Notifications & audit ----------
create policy "own notifications" on public.notifications for select to authenticated using (
  recipient_role = (select private.my_profile_role())
  and (recipient_id is null or recipient_id = (select private.my_recipient_id()))
);
create policy "mark own notifications read" on public.notifications for update to authenticated
  using (recipient_role = (select private.my_profile_role()) and (recipient_id is null or recipient_id = (select private.my_recipient_id())))
  with check (recipient_role = (select private.my_profile_role()) and (recipient_id is null or recipient_id = (select private.my_recipient_id())));
create policy "owner and managers send messages" on public.notifications for insert to authenticated
  with check ((select private.my_profile_role()) in ('owner', 'manager'));

create policy "owner reads activity" on public.activity_logs for select to authenticated using ((select private.is_owner()));
create policy "staff write activity" on public.activity_logs for insert to authenticated
  with check ((select private.my_profile_role()) in ('owner', 'manager', 'employee', 'bank'));

create policy "metrics visible by scope" on public.employee_monthly_metrics for select to authenticated using ((select private.can_see_employee(employee_id)));
create policy "owner manages metrics" on public.employee_monthly_metrics for all to authenticated using ((select private.is_owner())) with check ((select private.is_owner()));
create policy "daily activity visible by scope" on public.employee_daily_activity for select to authenticated using ((select private.can_see_employee(employee_id)));
create policy "owner manages daily activity" on public.employee_daily_activity for all to authenticated using ((select private.is_owner())) with check ((select private.is_owner()));
create policy "owner reads business figures" on public.business_monthly for select to authenticated using ((select private.is_owner()));
create policy "owner manages business figures" on public.business_monthly for all to authenticated using ((select private.is_owner())) with check ((select private.is_owner()));

-- =====================================================================
-- Signup: every new login gets a profile; customers are matched by phone
-- =====================================================================
create or replace function private.normalize_phone(p text) returns text
language sql immutable set search_path = '' as $$
  select right(regexp_replace(coalesce(p, ''), '\D', '', 'g'), 10)
$$;

create or replace function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_phone text := private.normalize_phone(new.phone);
  v_name text := coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', 'New Customer');
  v_customer uuid;
begin
  if v_phone ~ '^[6-9][0-9]{9}$' then
    select id into v_customer from public.customers where phone = v_phone;
  end if;
  insert into public.profiles (id, role, full_name, phone, email, customer_id)
  values (new.id, 'customer', v_name, nullif(v_phone, ''), new.email, v_customer);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function private.handle_new_user();

-- =====================================================================
-- Internal helpers used by the public RPCs
-- =====================================================================
create or replace function private.actor_name() returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select p.full_name from public.profiles p where p.id = (select auth.uid())), 'Website')
$$;

create or replace function private.notify(p_role public.app_role, p_recipient uuid, p_title text, p_body text, p_kind public.notification_kind, p_link text)
returns void language sql security definer set search_path = '' as $$
  insert into public.notifications (recipient_role, recipient_id, title, body, kind, link)
  values (p_role, p_recipient, p_title, p_body, p_kind, p_link)
$$;

create or replace function private.log(p_action text, p_target text) returns void
language sql security definer set search_path = '' as $$
  insert into public.activity_logs (actor, actor_role, action, target)
  values (private.actor_name(), coalesce(private.my_profile_role()::text, 'system'), p_action, p_target)
$$;

-- Finds the customer for a phone number (or the signed-in customer), creating one if needed.
-- New customers are assigned to the active employee with the fewest customers at that location.
create or replace function private.ensure_customer(p_name text, p_phone text, p_location text, p_interest text)
returns public.customers language plpgsql security definer set search_path = '' as $$
declare
  v_phone text := private.normalize_phone(p_phone);
  v_row public.customers;
  v_emp uuid;
begin
  if private.my_customer_id() is not null then
    select * into v_row from public.customers where id = private.my_customer_id();
    return v_row;
  end if;
  if v_phone !~ '^[6-9][0-9]{9}$' then
    raise exception 'Enter a valid 10-digit mobile number' using errcode = '22023';
  end if;
  if char_length(trim(coalesce(p_name, ''))) < 2 then
    raise exception 'Name is required' using errcode = '22023';
  end if;
  select * into v_row from public.customers where phone = v_phone;
  if found then return v_row; end if;

  select e.id into v_emp from public.employees e
  where e.status = 'active'
  order by (e.location = p_location) desc, (select count(*) from public.customers c where c.employee_id = e.id), e.joined_at
  limit 1;

  insert into public.customers (name, phone, location, source, status, employee_id, interest)
  values (trim(p_name), v_phone, coalesce(nullif(p_location, ''), 'Bawdikheda'), 'website', 'lead', v_emp, coalesce(p_interest, 'tractor'))
  returning * into v_row;

  -- link a signed-in customer account that had no customer record yet
  update public.profiles set customer_id = v_row.id
  where id = (select auth.uid()) and role = 'customer' and customer_id is null;
  return v_row;
end $$;

-- =====================================================================
-- Public RPCs used by the website forms (anonymous visitors allowed)
-- =====================================================================
create or replace function public.submit_enquiry(
  p_name text, p_phone text, p_type public.enquiry_type, p_message text,
  p_vehicle_id uuid default null, p_location text default null, p_budget integer default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_vehicle public.vehicles;
  v_cust public.customers;
  v_mgr uuid;
  v_ref text;
begin
  if char_length(trim(coalesce(p_message, ''))) < 3 then raise exception 'Message is required' using errcode = '22023'; end if;
  if p_vehicle_id is not null then select * into v_vehicle from public.vehicles where id = p_vehicle_id; end if;
  v_cust := private.ensure_customer(p_name, p_phone, p_location, coalesce(v_vehicle.category::text, 'tractor'));
  select manager_id into v_mgr from public.employees where id = v_cust.employee_id;

  insert into public.enquiries (customer_id, vehicle_id, category, type, source, manager_id, employee_id, location, budget, message)
  values (v_cust.id, p_vehicle_id, coalesce(v_vehicle.category::text, 'other'), p_type, 'website', v_mgr, v_cust.employee_id,
          coalesce(nullif(p_location, ''), v_cust.location), coalesce(p_budget, v_vehicle.price), left(trim(p_message), 2000))
  returning ref into v_ref;

  insert into public.interactions (customer_id, type, text, by_name)
  values (v_cust.id, 'enquiry', initcap(p_type::text) || ' enquiry' || coalesce(' for ' || v_vehicle.brand || ' ' || v_vehicle.model, '') || ' via website', 'Website');

  perform private.notify('owner', null, 'New enquiry received', v_ref || ' · ' || v_cust.name, 'enquiry', '/app/owner/enquiries');
  if v_cust.employee_id is not null then
    perform private.notify('employee', v_cust.employee_id, 'New enquiry assigned', v_ref || ' · ' || v_cust.name || ' — call within 30 minutes.', 'enquiry', '/app/employee/enquiries');
  end if;
  if v_mgr is not null then
    perform private.notify('manager', v_mgr, 'New case', v_ref || ' assigned to your team.', 'enquiry', '/app/manager/cases');
  end if;
  perform private.log('submitted enquiry', v_ref || ' (' || v_cust.name || ')');
  return v_ref;
end $$;

create or replace function public.submit_finance_application(
  p_name text, p_phone text, p_vehicle_category public.vehicle_category, p_vehicle_name text,
  p_vehicle_price integer, p_loan_amount integer, p_bank_id uuid, p_employment text,
  p_location text default null, p_info text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_cust public.customers;
  v_bank public.banks;
  v_id uuid;
  v_ref text;
begin
  select * into v_bank from public.banks where id = p_bank_id;
  if not found then raise exception 'Choose a valid bank' using errcode = '22023'; end if;
  if coalesce(p_loan_amount, 0) <= 0 or coalesce(p_vehicle_price, 0) <= 0 or p_loan_amount > p_vehicle_price then
    raise exception 'Loan amount must be positive and not more than the vehicle price' using errcode = '22023';
  end if;
  v_cust := private.ensure_customer(p_name, p_phone, p_location, p_vehicle_category::text);

  insert into public.finance_applications (customer_id, bank_id, employee_id, vehicle_category, vehicle_name, vehicle_price, loan_amount, employment, location, info)
  values (v_cust.id, p_bank_id, v_cust.employee_id, p_vehicle_category, left(p_vehicle_name, 200), p_vehicle_price, p_loan_amount,
          left(coalesce(p_employment, ''), 300), coalesce(nullif(p_location, ''), v_cust.location), left(p_info, 2000))
  returning id, ref into v_id, v_ref;

  insert into public.finance_documents (application_id, name)
  select v_id, d from unnest(array['Aadhaar card', 'PAN card', 'Bank statement (6 months)', 'Income proof / Land records (Khasra-B1)', 'Passport photographs', 'Vehicle quotation']) d;
  insert into public.finance_status_history (application_id, status, by_name) values (v_id, 'submitted', 'Website');

  perform private.notify('owner', null, 'New finance lead', v_ref || ' · ' || v_cust.name || ' → ' || v_bank.short_name, 'finance', '/app/owner/finance');
  perform private.notify('bank', p_bank_id, 'New finance application', v_ref || ' · ' || v_cust.name || ' · ' || p_vehicle_name, 'finance', '/app/bank/applications/' || v_ref);
  if v_cust.employee_id is not null then
    perform private.notify('employee', v_cust.employee_id, 'New finance lead', v_cust.name || ' applied for ' || p_vehicle_name || ' finance.', 'finance', '/app/employee/finance-leads');
  end if;
  perform private.log('submitted finance application', v_ref || ' (' || v_cust.name || ')');
  return v_ref;
end $$;

create or replace function public.submit_service_request(
  p_name text, p_phone text, p_vehicle_type public.vehicle_category, p_brand text, p_model text,
  p_requirement text, p_preferred_date date, p_location text default null, p_notes text default '')
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_cust public.customers;
  v_ref text;
begin
  if p_preferred_date is null or p_preferred_date < current_date then
    raise exception 'Preferred date cannot be in the past' using errcode = '22023';
  end if;
  v_cust := private.ensure_customer(p_name, p_phone, p_location, 'service');
  insert into public.service_requests (customer_id, employee_id, vehicle_type, brand, model, requirement, preferred_date, location, notes)
  values (v_cust.id, v_cust.employee_id, p_vehicle_type, left(p_brand, 100), left(p_model, 100), left(p_requirement, 200), p_preferred_date,
          coalesce(nullif(p_location, ''), v_cust.location), left(coalesce(p_notes, ''), 2000))
  returning ref into v_ref;
  perform private.notify('owner', null, 'New service request', v_ref || ' · ' || v_cust.name || ' · ' || p_brand || ' ' || p_model, 'service', '/app/owner/service');
  if v_cust.employee_id is not null then
    perform private.notify('employee', v_cust.employee_id, 'New service lead', v_cust.name || ' — ' || p_requirement, 'service', '/app/employee/service-leads');
  end if;
  perform private.log('booked service', v_ref || ' (' || v_cust.name || ')');
  return v_ref;
end $$;

create or replace function public.submit_gold_lead(
  p_name text, p_phone text, p_gold_grams numeric, p_loan_amount integer, p_bank_id uuid, p_location text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_cust public.customers;
  v_ref text;
begin
  if coalesce(p_gold_grams, 0) <= 0 or coalesce(p_loan_amount, 0) <= 0 then
    raise exception 'Enter gold quantity and loan amount' using errcode = '22023';
  end if;
  if not exists (select 1 from public.banks where id = p_bank_id and 'Gold loan' = any (products)) then
    raise exception 'Choose a gold-loan partner' using errcode = '22023';
  end if;
  v_cust := private.ensure_customer(p_name, p_phone, p_location, 'gold');
  insert into public.gold_leads (customer_id, employee_id, bank_id, gold_grams, loan_amount, location)
  values (v_cust.id, v_cust.employee_id, p_bank_id, p_gold_grams, p_loan_amount, coalesce(nullif(p_location, ''), v_cust.location))
  returning ref into v_ref;
  perform private.notify('owner', null, 'New gold loan lead', v_ref || ' · ' || v_cust.name || ' · ' || p_gold_grams || ' g', 'finance', '/app/owner/gold');
  perform private.log('submitted gold loan enquiry', v_ref || ' (' || v_cust.name || ')');
  return v_ref;
end $$;

create or replace function public.submit_review(
  p_name text, p_location text, p_rating integer, p_text text, p_topic public.review_topic default 'general')
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if p_rating not between 1 and 5 then raise exception 'Rating must be 1 to 5' using errcode = '22023'; end if;
  if char_length(trim(coalesce(p_text, ''))) < 15 then raise exception 'Please write at least 15 characters' using errcode = '22023'; end if;
  if char_length(trim(coalesce(p_name, ''))) < 2 then raise exception 'Name is required' using errcode = '22023'; end if;
  insert into public.reviews (customer_id, name, location, rating, text, topic, status)
  values (private.my_customer_id(), left(trim(p_name), 80), left(coalesce(p_location, ''), 80), p_rating, left(trim(p_text), 2000), p_topic, 'pending')
  returning id into v_id;
  perform private.notify('owner', null, 'New customer feedback', left(trim(p_name), 80) || ' rated ' || p_rating || '★ — awaiting moderation.', 'feedback', '/app/owner/reviews');
  return v_id;
end $$;

revoke all on function public.submit_enquiry, public.submit_finance_application, public.submit_service_request, public.submit_gold_lead, public.submit_review from public;
grant execute on function public.submit_enquiry, public.submit_finance_application, public.submit_service_request, public.submit_gold_lead, public.submit_review to anon, authenticated;

-- =====================================================================
-- Finance status changes write history and notify the customer
-- =====================================================================
create or replace function private.on_finance_status_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status is distinct from old.status then
    insert into public.finance_status_history (application_id, status, by_name)
    values (new.id, new.status, private.actor_name());
    perform private.notify('customer', new.customer_id, 'Finance application update', new.ref || ' is now “' || replace(new.status::text, '-', ' ') || '”.', 'finance', '/app/customer/finance');
    if private.my_profile_role() = 'bank' then
      perform private.notify('owner', null, 'Bank updated an application', new.ref || ' → ' || new.status, 'finance', '/app/owner/finance');
    end if;
    perform private.log('moved ' || new.ref || ' to ' || new.status::text || ' for', (select c.name from public.customers c where c.id = new.customer_id));
  end if;
  return new;
end $$;
create trigger finance_status_change after update of status on public.finance_applications
  for each row execute function private.on_finance_status_change();

-- Owner or the assigned bank changes the status; the remark is stored on the new history row
create or replace function public.update_finance_status(p_application_id uuid, p_status public.finance_status, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.finance_applications f where f.id = p_application_id
                 and (private.is_owner() or f.bank_id = private.my_bank_id())) then
    raise exception 'Application not found or not assigned to you' using errcode = '42501';
  end if;
  update public.finance_applications set status = p_status where id = p_application_id;
  if p_note is not null then
    update public.finance_status_history set note = left(p_note, 1000)
    where id = (select h.id from public.finance_status_history h where h.application_id = p_application_id order by h.created_at desc limit 1);
  end if;
end $$;
revoke all on function public.update_finance_status from public;
grant execute on function public.update_finance_status to authenticated;

-- =====================================================================
-- ROLLBACK of 20261230000038_enquiry_details.sql. The details kept with single enquiries are lost; what was filled into the
-- customer records stays.
-- =====================================================================
begin;
set local lock_timeout = '5s';
drop function public.submit_enquiry(text, text, public.enquiry_type, text, uuid, text, integer, jsonb);
drop function public.submit_gold_lead(text, text, numeric, integer, uuid, text, boolean, text, text, jsonb);
CREATE OR REPLACE FUNCTION public.submit_enquiry(p_name text, p_phone text, p_type enquiry_type, p_message text, p_vehicle_id uuid DEFAULT NULL::uuid, p_location text DEFAULT NULL::text, p_budget integer DEFAULT NULL::integer)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_vehicle public.vehicles;
  v_cust public.customers;
  v_mgr uuid;
  v_ref text;
  v_repeat text;
begin
  if char_length(trim(coalesce(p_message, ''))) < 3 then raise exception 'Message is required' using errcode = '22023'; end if;
  if p_vehicle_id is not null then select * into v_vehicle from public.vehicles where id = p_vehicle_id; end if;
  v_repeat := private.form_gate('vehicle_enquiry', p_phone, null, jsonb_build_array(p_name, private.normalize_phone(p_phone), p_type, trim(p_message), p_vehicle_id, p_location, p_budget));
  if v_repeat is not null then return v_repeat; end if;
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
  perform private.form_done(v_ref);
  return v_ref;
end $function$
;
CREATE OR REPLACE FUNCTION public.submit_finance_enquiry(p jsonb)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_cust public.customers;
  v_partners uuid[] := '{}';
  v_price numeric; v_loan numeric;
  v_recommend boolean := coalesce((p->>'recommend_partners')::boolean, false);
  v_id uuid; v_ref text; v_emp uuid; v_auto boolean;
  v_vehicle uuid;
  pid uuid;
  v_repeat text;
begin
  if coalesce((p->>'consent')::boolean, false) is not true then raise exception 'Please agree to be contacted so we can help with your enquiry' using errcode = '22023'; end if;
  if (p->>'vehicle_category') not in ('tractor', 'car', 'harvester', 'jcb', 'pickup', 'matador', 'commercial') then raise exception 'Choose a vehicle category' using errcode = '22023'; end if;
  if (p->>'vehicle_condition') not in ('new', 'used') then raise exception 'Choose new or used' using errcode = '22023'; end if;
  if (p->>'employment_type') not in ('farmer', 'salaried', 'self-employed', 'business', 'transporter', 'contractor', 'other') then raise exception 'Choose your employment or business type' using errcode = '22023'; end if;
  if char_length(trim(coalesce(p->>'city', ''))) < 2 then raise exception 'Enter your city' using errcode = '22023'; end if;
  if char_length(trim(coalesce(p->>'state', ''))) < 2 then raise exception 'Enter your state' using errcode = '22023'; end if;
  if char_length(trim(coalesce(p->>'vehicle_description', ''))) < 2 then raise exception 'Enter the vehicle brand and model' using errcode = '22023'; end if;
  if nullif(p->>'email', '') is not null and (p->>'email') !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Enter a valid email or leave it empty' using errcode = '22023'; end if;
  begin v_price := (p->>'vehicle_price')::numeric; v_loan := (p->>'loan_amount')::numeric; exception when others then v_price := null; end;
  if v_price is null or v_price <= 0 or v_price > 1000000000 then raise exception 'Enter the estimated vehicle price' using errcode = '22023'; end if;
  if v_loan is null or v_loan <= 0 then raise exception 'Enter the finance amount you need' using errcode = '22023'; end if;
  if v_loan > v_price then raise exception 'Finance amount cannot be more than the vehicle price' using errcode = '22023'; end if;
  if jsonb_typeof(p->'partner_ids') = 'array' then
    for pid in select (x)::uuid from jsonb_array_elements_text(p->'partner_ids') x loop
      if not exists (select 1 from public.finance_partners f where f.id = pid and f.public_visibility) then raise exception 'Choose partners from the list' using errcode = '22023'; end if;
      v_partners := array_append(v_partners, pid);
    end loop;
  end if;
  if cardinality(v_partners) > 13 then raise exception 'Too many partners selected' using errcode = '22023'; end if;
  if cardinality(v_partners) = 0 and not v_recommend then raise exception 'Choose a finance company or let us recommend one' using errcode = '22023'; end if;
  if nullif(p->>'vehicle_id', '') is not null then select id into v_vehicle from public.vehicles where id = (p->>'vehicle_id')::uuid; end if;

  v_repeat := private.form_gate('finance_enquiry', p->>'phone', p->>'email', p);
  if v_repeat is not null then return v_repeat; end if;
  v_cust := private.ensure_customer(p->>'name', p->>'phone', p->>'city', p->>'vehicle_category');
  select coalesce(auto_assign, true) into v_auto from public.settings where id;
  v_emp := case when coalesce(v_auto, true) then v_cust.employee_id end;

  insert into public.finance_enquiries (customer_id, profile_id, employee_id, name, phone, email, city, state, vehicle_category, vehicle_condition, vehicle_id, vehicle_description,
    vehicle_price, loan_amount, recommend_partners, employment_type, requirements, consent, consent_text)
  values (v_cust.id, case when private.my_customer_id() is not null then (select auth.uid()) end, v_emp,
    case when private.my_customer_id() is not null then v_cust.name else left(trim(p->>'name'), 80) end, v_cust.phone,
    nullif(lower(trim(p->>'email')), ''), left(trim(p->>'city'), 80), left(trim(p->>'state'), 60), p->>'vehicle_category', p->>'vehicle_condition', v_vehicle,
    left(trim(p->>'vehicle_description'), 200), v_price, v_loan, v_recommend or cardinality(v_partners) = 0, p->>'employment_type',
    nullif(left(trim(coalesce(p->>'requirements', '')), 2000), ''), true,
    'I agree to be contacted by LOVEWANSHI ENTERPRISES AND AUTO DEALER and the finance partners I selected about this enquiry by call, SMS or WhatsApp.')
  returning id, ref into v_id, v_ref;
  insert into public.finance_enquiry_preferences (enquiry_id, partner_id) select v_id, x from unnest(v_partners) x on conflict do nothing;
  insert into public.finance_enquiry_status_history (enquiry_id, to_status, note, actor, actor_role) values (v_id, 'new', 'Enquiry received', 'Website', 'customer');
  if v_cust.email is null and nullif(p->>'email', '') is not null and private.my_customer_id() is not null then update public.customers set email = lower(trim(p->>'email')) where id = v_cust.id; end if;

  perform private.notify('owner', null, 'New finance enquiry', v_ref || ' · ' || v_cust.name || ' · ' || (p->>'vehicle_description'), 'finance', '/app/owner/finance/enquiries/' || v_id);
  if v_emp is not null then
    perform private.notify('employee', v_emp, 'New finance enquiry', v_ref || ' · ' || v_cust.name, 'finance', '/app/employee/finance-leads/' || v_id);
  end if;
  perform private.log('submitted finance enquiry', v_ref || ' (' || v_cust.name || ')');
  perform private.form_done(v_ref);
  return v_ref;
end $function$
;
CREATE OR REPLACE FUNCTION public.submit_gold_lead(p_name text, p_phone text, p_gold_grams numeric, p_loan_amount integer, p_bank_id uuid, p_location text, p_consent boolean, p_consent_text text, p_privacy_version text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_cust public.customers; v_ref text; v_repeat text;
begin
  if p_consent is distinct from true then
    raise exception 'Please agree so we can contact you about this enquiry' using errcode = '22023';
  end if;
  if coalesce(char_length(trim(p_consent_text)), 0) not between 20 and 1000 then
    raise exception 'Please reload the page and try again' using errcode = '22023';
  end if;
  -- published versions of the privacy policy (the date shown on the privacy page)
  if p_privacy_version is null or p_privacy_version not in ('2026-12-27', '2026-12-29') then
    raise exception 'Please reload the page and try again' using errcode = '22023';
  end if;
  if not coalesce(p_gold_grams > 0 and p_gold_grams <= 10000 and p_loan_amount > 0 and p_loan_amount <= 1000000000, false) then
    raise exception 'Enter gold quantity and loan amount' using errcode = '22023';
  end if;
  if p_bank_id is not null and not exists (select 1 from public.finance_partners where id = p_bank_id and public_visibility) then
    raise exception 'Choose a listed partner, or let us recommend one' using errcode = '22023';
  end if;
  v_repeat := private.form_gate('gold_loan', p_phone, null, jsonb_build_array(p_name, private.normalize_phone(p_phone), p_gold_grams, p_loan_amount, p_bank_id, p_location));
  if v_repeat is not null then return v_repeat; end if;
  v_cust := private.ensure_customer(p_name, p_phone, p_location, 'gold');
  insert into public.gold_leads (customer_id, employee_id, bank_id, gold_grams, loan_amount, location, consent, consent_text, consent_at, privacy_version)
  values (v_cust.id, v_cust.employee_id, p_bank_id, p_gold_grams, p_loan_amount, coalesce(nullif(p_location, ''), v_cust.location),
    true, trim(p_consent_text), now(), p_privacy_version)
  returning ref into v_ref;
  perform private.notify('owner', null, 'New gold loan lead', v_ref || ' · ' || v_cust.name || ' · ' || p_gold_grams || ' g', 'finance', '/app/owner/gold');
  perform private.log('submitted gold loan enquiry', v_ref || ' (' || v_cust.name || ')');
  perform private.form_done(v_ref);
  return v_ref;
end $function$
;

drop function private.save_enquiry_details(text, uuid, uuid, jsonb);
drop table public.enquiry_details;
do $$ declare f text; begin
  foreach f in array array['public.submit_enquiry(text,text,public.enquiry_type,text,uuid,text,integer)', 'public.submit_gold_lead(text,text,numeric,integer,uuid,text,boolean,text,text)'] loop
    execute format('revoke all on function %s from public', f);
    execute format('grant execute on function %s to anon, authenticated, service_role', f);
  end loop;
end $$;
commit;

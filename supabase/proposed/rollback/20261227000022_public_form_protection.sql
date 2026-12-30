-- =====================================================================
-- ROLLBACK of 20261227000022_public_form_protection.sql. Run only if that migration was applied and must be undone.
--   * Undo 20261227000026 and 20261227000025 first if they were applied.
--   * No enquiry, booking or lead is touched. Only the hashed form counters and passes are removed.
-- =====================================================================
begin;
set local lock_timeout = '5s';
do $$ begin
  if exists (select 1 from pg_catalog.pg_proc where pronamespace = 'public'::regnamespace and proname = 'submit_gold_lead' and pronargs > 6) then raise exception 'Undo 20261227000025_gold_loan_consent.sql first'; end if;
end $$;
select cron.unschedule('form-guard-cleanup');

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
end $function$;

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
  return v_ref;
end $function$;

CREATE OR REPLACE FUNCTION public.submit_service_booking(p jsonb)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_cat public.service_categories;
  v_brand public.vehicle_brands;
  v_model public.vehicle_models;
  v_service public.service_catalog;
  v_package public.service_packages;
  v_cust public.customers;
  v_brand_name text := trim(coalesce(p->>'brand_name', ''));
  v_model_name text := trim(coalesce(p->>'model_name', ''));
  v_date date;
  v_photos text[] := coalesce((select array_agg(x) from jsonb_array_elements_text(coalesce(p->'photos', '[]')) x), '{}');
  v_summary text := trim(coalesce(p->>'service_summary', ''));
  v_staff boolean := private.is_staff();
  v_emp uuid;
  v_ref text;
  v_id uuid;
  v_auto boolean;
begin
  select * into v_cat from public.service_categories where (slug = p->>'category' or id::text = p->>'category') and (published or v_staff);
  if not found then raise exception 'Choose a vehicle category' using errcode = '22023'; end if;

  if nullif(p->>'brand_id', '') is not null then
    select * into v_brand from public.vehicle_brands where id = (p->>'brand_id')::uuid;
    if found then v_brand_name := v_brand.name; end if;
  end if;
  if nullif(p->>'model_id', '') is not null then
    select * into v_model from public.vehicle_models where id = (p->>'model_id')::uuid and category_id = v_cat.id;
    if found then v_model_name := v_model.name;
      if v_brand.id is null then select * into v_brand from public.vehicle_brands where id = v_model.brand_id; v_brand_name := v_brand.name; end if;
    end if;
  end if;
  if char_length(v_brand_name) < 1 then raise exception 'Enter the vehicle brand' using errcode = '22023'; end if;
  if char_length(v_model_name) < 1 then raise exception 'Enter the vehicle model' using errcode = '22023'; end if;

  if nullif(p->>'service_id', '') is not null then
    select * into v_service from public.service_catalog where id = (p->>'service_id')::uuid and (published or v_staff);
  end if;
  if nullif(p->>'package_id', '') is not null then
    select * into v_package from public.service_packages where id = (p->>'package_id')::uuid and (published or v_staff);
  end if;
  if v_summary = '' then v_summary := coalesce(v_package.name, v_service.name, ''); end if;
  if char_length(v_summary) < 2 then raise exception 'Choose or describe the service you need' using errcode = '22023'; end if;

  begin v_date := (p->>'preferred_date')::date; exception when others then v_date := null; end;
  if v_date is null or v_date < current_date then raise exception 'Choose a preferred date from today onwards' using errcode = '22023'; end if;
  if v_date > current_date + 120 then raise exception 'Choose a date within the next 4 months' using errcode = '22023'; end if;
  if exists (select 1 from unnest(v_photos) x where x !~ '^uploads/[0-9a-f-]{36}/[A-Za-z0-9._-]{1,80}$') then
    raise exception 'Photo upload is not valid' using errcode = '22023';
  end if;
  if nullif(p->>'email', '') is not null and (p->>'email') !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Enter a valid email or leave it empty' using errcode = '22023';
  end if;

  -- staff booking a walk-in customer must not attach it to themselves
  v_cust := private.ensure_customer(p->>'name', p->>'phone', p->>'location', 'service');
  select coalesce(auto_assign, true) into v_auto from public.settings where id;
  v_emp := case when coalesce(v_auto, true) then v_cust.employee_id end;

  insert into public.service_bookings (customer_id, profile_id, employee_id, name, phone, email, category_id, brand_id, brand_name, model_id, model_name,
    registration_no, service_id, package_id, service_summary, preferred_date, preferred_time, problem, photos, location, source)
  values (v_cust.id, case when private.my_customer_id() is not null then (select auth.uid()) end, v_emp,
    case when private.my_customer_id() is not null then v_cust.name else left(trim(p->>'name'), 80) end,
    v_cust.phone, nullif(lower(trim(p->>'email')), ''), v_cat.id, v_brand.id, left(v_brand_name, 60), v_model.id, left(v_model_name, 80),
    nullif(upper(regexp_replace(coalesce(p->>'registration_no', ''), '[^A-Za-z0-9 -]', '', 'g')), ''),
    v_service.id, v_package.id, left(v_summary, 300), v_date, nullif(p->>'preferred_time', ''), left(coalesce(p->>'problem', ''), 2000), v_photos,
    coalesce(nullif(p->>'location', ''), v_cust.location),
    case when v_staff and (p->>'source') in ('walk-in', 'phone', 'whatsapp', 'referral', 'facebook') then (p->>'source')::public.lead_source else 'website' end)
  returning id, ref into v_id, v_ref;

  if v_cust.email is null and nullif(p->>'email', '') is not null and private.my_customer_id() is not null then
    update public.customers set email = lower(trim(p->>'email')) where id = v_cust.id;
  end if;
  perform private.notify('owner', null, 'New service booking', v_ref || ' · ' || v_cust.name || ' · ' || v_brand_name || ' ' || v_model_name, 'service', '/app/owner/service-centre/bookings/' || v_id);
  if v_emp is not null then
    perform private.notify('employee', v_emp, 'New service booking', v_ref || ' · ' || v_cust.name || ' — ' || v_summary, 'service', '/app/employee/service-leads');
  end if;
  perform private.log('booked service', v_ref || ' (' || v_cust.name || ')');
  return v_ref;
end $function$;

CREATE OR REPLACE FUNCTION public.request_spare_part(p jsonb)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_part public.spare_parts;
  v_cust public.customers;
  v_ref text;
  v_qty int;
begin
  if nullif(p->>'part_id', '') is not null then
    select * into v_part from public.spare_parts where id = (p->>'part_id')::uuid and published;
  end if;
  begin v_qty := coalesce((p->>'quantity')::int, 1); exception when others then v_qty := 0; end;
  if v_qty not between 1 and 999 then raise exception 'Quantity must be between 1 and 999' using errcode = '22023'; end if;
  if char_length(trim(coalesce(v_part.name, p->>'part_name', ''))) < 2 then raise exception 'Enter the part name' using errcode = '22023'; end if;
  v_cust := private.ensure_customer(p->>'name', p->>'phone', p->>'location', 'parts');
  insert into public.spare_part_enquiries (part_id, part_name, part_number, category_id, brand_name, model_name, quantity, name, phone, message, customer_id, employee_id)
  values (v_part.id, left(coalesce(v_part.name, trim(p->>'part_name')), 150), left(coalesce(v_part.sku, nullif(trim(p->>'part_number'), '')), 60),
    (select id from public.service_categories where slug = p->>'category'),
    left(nullif(trim(p->>'brand_name'), ''), 60), left(nullif(trim(p->>'model_name'), ''), 80), v_qty, v_cust.name, v_cust.phone,
    left(nullif(trim(p->>'message'), ''), 1000), v_cust.id, v_cust.employee_id)
  returning ref into v_ref;
  perform private.notify('owner', null, 'Spare part request', v_ref || ' · ' || coalesce(v_part.name, p->>'part_name') || ' × ' || v_qty || ' · ' || v_cust.name, 'enquiry', '/app/owner/service-centre?tab=enquiries');
  perform private.log('requested a spare part', v_ref || ' (' || v_cust.name || ')');
  return v_ref;
end $function$;

CREATE OR REPLACE FUNCTION public.submit_gold_lead(p_name text, p_phone text, p_gold_grams numeric, p_loan_amount integer, p_bank_id uuid, p_location text DEFAULT NULL::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_cust public.customers; v_ref text;
begin
  if coalesce(p_gold_grams, 0) <= 0 or coalesce(p_loan_amount, 0) <= 0 then raise exception 'Enter gold quantity and loan amount' using errcode = '22023'; end if;
  if p_bank_id is not null and not exists (select 1 from public.finance_partners where id = p_bank_id and public_visibility) then
    raise exception 'Choose a listed partner, or let us recommend one' using errcode = '22023';
  end if;
  v_cust := private.ensure_customer(p_name, p_phone, p_location, 'gold');
  insert into public.gold_leads (customer_id, employee_id, bank_id, gold_grams, loan_amount, location)
  values (v_cust.id, v_cust.employee_id, p_bank_id, p_gold_grams, p_loan_amount, coalesce(nullif(p_location, ''), v_cust.location))
  returning ref into v_ref;
  perform private.notify('owner', null, 'New gold loan lead', v_ref || ' · ' || v_cust.name || ' · ' || p_gold_grams || ' g', 'finance', '/app/owner/gold');
  perform private.log('submitted gold loan enquiry', v_ref || ' (' || v_cust.name || ')');
  return v_ref;
end $function$;

CREATE OR REPLACE FUNCTION public.submit_review(p_name text, p_location text, p_rating integer, p_text text, p_topic review_topic DEFAULT 'general'::review_topic)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
end $function$;

CREATE OR REPLACE FUNCTION private.queue_whatsapp()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  s public.whatsapp_settings;
  v_event text := tg_argv[0];
begin
  select * into s from public.whatsapp_settings where id;
  if not found or not s.enabled or s.token_hint is null or s.phone_number_id is null then return new; end if;
  if tg_op = 'UPDATE' and new.status is not distinct from old.status then return new; end if;
  if (v_event = 'enquiry' and not (s.notify_enquiry or s.notify_owner))
  or (v_event = 'finance' and not s.notify_finance and tg_op = 'UPDATE')
  or (v_event = 'finance' and tg_op = 'INSERT' and not (s.notify_finance or s.notify_owner))
  or (v_event = 'service' and not (s.notify_service or s.notify_owner))
  or (v_event = 'gold' and not (s.notify_gold or s.notify_owner)) then
    return new;
  end if;
  perform net.http_post(
    url := 'https://hmvigwwbphxphrhbyjxn.supabase.co/functions/v1/whatsapp/notify',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-lw-hook', private.vault_get('whatsapp_hook_secret')),
    body := jsonb_build_object('event', v_event, 'op', lower(tg_op), 'id', new.id, 'status', new.status)
  );
  return new;
exception when others then
  -- a WhatsApp problem must never block saving the enquiry itself
  return new;
end $function$;

CREATE OR REPLACE FUNCTION private.automation_enqueue(p_type text, p_table text, p_id uuid, p_payload jsonb, p_dedupe text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  insert into public.automation_events (event_type, entity_table, entity_id, payload, dedupe_key)
  values (p_type, p_table, p_id, coalesce(p_payload, '{}'::jsonb), p_dedupe)
  on conflict (dedupe_key) do nothing;
exception when others then
  raise warning 'automation_enqueue failed: %', sqlerrm;   -- never block the business write
end $function$;

CREATE OR REPLACE FUNCTION public.track_service_booking(p_ref text, p_phone text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_ref text := upper(trim(coalesce(p_ref, '')));
  v_phone text := private.normalize_phone(coalesce(p_phone, ''));
  b public.service_bookings;
begin
  if (select count(*) from public.service_track_attempts where ref = v_ref and not ok and created_at > now() - interval '1 hour') >= 8 then
    raise exception 'Too many attempts for this booking. Please try again in an hour or call us.' using errcode = '22023';
  end if;
  select * into b from public.service_bookings where ref = v_ref;
  if not found or not coalesce(b.phone = v_phone or b.customer_id = private.my_customer_id() or private.can_manage_booking(b.id), false) then
    insert into public.service_track_attempts (ref, ok) values (left(v_ref, 20), false);
    raise exception 'No booking matches that reference and mobile number' using errcode = '22023';
  end if;
  insert into public.service_track_attempts (ref, ok) values (v_ref, true);
  return jsonb_build_object(
    'ref', b.ref, 'status', b.status, 'name', b.name, 'created_at', b.created_at,
    'category', (select name from public.service_categories where id = b.category_id),
    'brand', b.brand_name, 'model', b.model_name, 'registration_no', b.registration_no,
    'service', b.service_summary, 'problem', b.problem, 'preferred_date', b.preferred_date, 'preferred_time', b.preferred_time,
    'estimated_completion', b.estimated_completion, 'completed_at', b.completed_at, 'cancelled_reason', b.cancelled_reason,
    'events', coalesce((select jsonb_agg(jsonb_build_object('status', e.status, 'note', e.note, 'at', e.created_at) order by e.created_at)
                        from public.service_booking_events e where e.booking_id = b.id and e.visible_to_customer), '[]'),
    'inspections', coalesce((select jsonb_agg(jsonb_build_object('findings', r.findings, 'recommendations', r.recommendations, 'odometer', r.odometer, 'at', r.created_at) order by r.created_at)
                        from public.service_inspection_reports r where r.booking_id = b.id and r.visible_to_customer), '[]'),
    'parts', coalesce((select jsonb_agg(jsonb_build_object('description', i.description, 'quantity', i.quantity) order by i.created_at)
                        from public.service_booking_items i where i.booking_id = b.id and i.kind = 'part'), '[]'),
    'quotations', coalesce((select jsonb_agg(jsonb_build_object('id', q.id, 'ref', q.ref, 'kind', q.kind, 'status', q.status, 'lines', q.lines,
                        'parts_total', q.parts_total, 'labour_total', q.labour_total, 'inspection_total', q.inspection_total, 'package_total', q.package_total,
                        'additional_total', q.additional_total, 'gst_total', q.gst_total, 'grand_total', q.grand_total, 'notes', q.notes,
                        'valid_until', q.valid_until, 'amount_paid', q.amount_paid, 'paid_at', q.paid_at, 'created_at', q.created_at) order by q.created_at)
                        from public.service_quotations q where q.booking_id = b.id and q.status in ('sent', 'approved', 'rejected', 'issued', 'paid')), '[]'),
    'feedback', (select jsonb_build_object('rating', f.rating, 'comment', f.comment) from public.service_feedback f where f.booking_id = b.id)
  );
end $function$;

drop function public.respond_service_quotation(text, text, uuid, boolean);
CREATE OR REPLACE FUNCTION public.respond_service_quotation(p_ref text, p_phone text, p_quotation uuid, p_approve boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare b public.service_bookings; q public.service_quotations;
begin
  perform public.track_service_booking(p_ref, p_phone); -- same checks and rate limit
  select * into b from public.service_bookings where ref = upper(trim(p_ref));
  select * into q from public.service_quotations where id = p_quotation and booking_id = b.id and kind = 'quotation' and status = 'sent';
  if not found then raise exception 'This quotation can no longer be changed' using errcode = '22023'; end if;
  update public.service_quotations set status = case when p_approve then 'approved' else 'rejected' end, decided_at = now() where id = q.id;
  insert into public.service_booking_events (booking_id, note, actor) values (b.id, 'Quotation ' || q.ref || case when p_approve then ' approved' else ' declined' end || ' by customer', b.name);
  perform private.notify('owner', null, 'Quotation ' || case when p_approve then 'approved' else 'declined' end, b.ref || ' · ' || q.ref || ' · ' || b.name, 'service', '/app/owner/service-centre/bookings/' || b.id);
  if b.employee_id is not null then
    perform private.notify('employee', b.employee_id, 'Quotation ' || case when p_approve then 'approved' else 'declined' end, b.ref || ' · ' || b.name, 'service', '/app/employee/service-leads');
  end if;
end $function$;

drop function public.submit_service_feedback(text, text, integer, text);
CREATE OR REPLACE FUNCTION public.submit_service_feedback(p_ref text, p_phone text, p_rating integer, p_comment text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare b public.service_bookings;
begin
  perform public.track_service_booking(p_ref, p_phone);
  select * into b from public.service_bookings where ref = upper(trim(p_ref));
  if b.status <> 'completed' then raise exception 'Feedback opens once the service is completed' using errcode = '22023'; end if;
  if p_rating not between 1 and 5 then raise exception 'Choose a rating from 1 to 5' using errcode = '22023'; end if;
  insert into public.service_feedback (booking_id, customer_id, rating, comment) values (b.id, b.customer_id, p_rating, nullif(left(trim(coalesce(p_comment, '')), 1500), ''))
  on conflict (booking_id) do update set rating = excluded.rating, comment = excluded.comment, published = false;
  perform private.notify('owner', null, 'New service feedback', b.ref || ' · ' || p_rating || '★ · ' || b.name, 'feedback', '/app/owner/service-centre?tab=feedback');
end $function$;

grant execute on function public.respond_service_quotation(text, text, uuid, boolean), public.submit_service_feedback(text, text, integer, text) to anon, authenticated, service_role;
grant execute on function public.submit_finance_application(text, text, public.vehicle_category, text, integer, integer, uuid, text, text, text) to anon, authenticated;

drop function private.track_check(text, text), private.answer_error(text), public.issue_form_pass(text), public.set_form_bot_check(text), public.set_form_ip_limit(text), public.form_protection_status(),
  private.form_gate(text, text, text, jsonb), private.form_done(text), private.form_messages_ok(), private.request_ip_hash(), private.request_header(text), private.form_hash(text);
drop index public.service_track_attempts_phone_idx, public.service_track_attempts_ip_idx;
alter table public.service_track_attempts drop column phone_hash, drop column ip_hash;
drop table private.form_passes, private.form_submissions, private.form_guard;

commit;

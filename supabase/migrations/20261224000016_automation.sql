-- =====================================================================
-- LOVEWANSHI — n8n automation backbone (additive; no existing table or
-- function is changed).
--
--   automation_settings     single row: test/live mode, n8n webhook URL, test recipients
--   automation_events       outbox written by AFTER triggers (minimal payload, unique dedupe_key)
--   automation_deliveries   one row per message (whatsapp / email / in_app), unique dedupe_key
--   automation_runs         heartbeat + result of every n8n workflow run
--
-- Supabase stays the source of truth: it decides WHO may receive a message
-- (automation_event_context / _due_followups / _daily_report / _rc_alerts).
-- n8n only formats and delivers. n8n never gets a Supabase key — it talks to
-- the `automation` Edge Function with one shared secret kept in Vault.
-- In TEST mode (default) nothing reaches a real person.
-- =====================================================================

-- ---------------------------------------------------------------- settings
create table public.automation_settings (
  id boolean primary key default true check (id),
  mode text not null default 'test' check (mode in ('test', 'live')),
  n8n_webhook_url text check (n8n_webhook_url is null or n8n_webhook_url ~ '^https://[^\s]+$'),
  site_url text not null default 'https://lovewanshi-platform.vercel.app' check (site_url ~ '^https://[^\s]+$'),
  test_phone text check (test_phone is null or test_phone ~ '^[0-9]{10,15}$'),
  test_email text check (test_email is null or test_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  templates jsonb not null default '{
    "staff_assignment": "staff_new_assignment",
    "staff_reminder": "staff_followup_reminder",
    "manager_escalation": "manager_escalation_alert",
    "documents_required": "documents_required",
    "rc_alert": "rc_limit_alert",
    "customer_enquiry": "enquiry_received",
    "customer_finance_status": "finance_status_update",
    "owner_lead": "new_lead_alert"
  }'::jsonb,
  secret_set_at timestamptz,
  updated_at timestamptz not null default now()
);
insert into public.automation_settings (id) values (true);
alter table public.automation_settings enable row level security;
create policy "automation settings: owner reads" on public.automation_settings for select to authenticated using (private.is_owner());
create policy "automation settings: owner updates" on public.automation_settings for update to authenticated using (private.is_owner()) with check (private.is_owner());
revoke update on public.automation_settings from authenticated;
grant update (mode, n8n_webhook_url, site_url, test_phone, test_email, templates) on public.automation_settings to authenticated;

create or replace function private.automation_settings_touch() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;
create trigger automation_settings_touch before update on public.automation_settings for each row execute function private.automation_settings_touch();

-- ---------------------------------------------------------------- outbox
create table public.automation_events (
  id uuid primary key default gen_random_uuid(),
  event_type text not null,
  entity_table text not null,
  entity_id uuid not null,
  payload jsonb not null default '{}'::jsonb,
  dedupe_key text not null unique,
  status text not null default 'pending' check (status in ('pending', 'sent', 'failed', 'skipped')),
  attempts int not null default 0,
  next_attempt_at timestamptz not null default now(),
  last_error text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index automation_events_due_idx on public.automation_events (next_attempt_at) where status = 'pending';
alter table public.automation_events enable row level security;
create policy "automation events: owner reads" on public.automation_events for select to authenticated using (private.is_owner());

create table public.automation_deliveries (
  id uuid primary key default gen_random_uuid(),
  event_id uuid references public.automation_events (id) on delete set null,
  workflow text not null,
  channel text not null check (channel in ('whatsapp', 'email', 'in_app')),
  recipient_role text not null check (recipient_role in ('owner', 'manager', 'employee', 'partner', 'customer')),
  recipient_id uuid,
  recipient_ref text,               -- masked phone / email, never the full value
  template text,
  subject text,
  is_test boolean not null default false,
  status text not null check (status in ('test', 'queued', 'sent', 'delivered', 'failed', 'skipped')),
  provider_id text,
  error text,
  dedupe_key text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index automation_deliveries_created_idx on public.automation_deliveries (created_at desc);
alter table public.automation_deliveries enable row level security;
create policy "automation deliveries: owner reads" on public.automation_deliveries for select to authenticated using (private.is_owner());

create table public.automation_runs (
  id uuid primary key default gen_random_uuid(),
  workflow text not null,
  execution_id text not null,
  status text not null check (status in ('running', 'success', 'error')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  summary jsonb,
  error text,
  unique (workflow, execution_id)
);
create index automation_runs_wf_idx on public.automation_runs (workflow, started_at desc);
alter table public.automation_runs enable row level security;
create policy "automation runs: owner reads" on public.automation_runs for select to authenticated using (private.is_owner());

-- ---------------------------------------------------------------- secret (owner generates; shown once)
create or replace function public.automation_rotate_secret() returns text
language plpgsql security definer set search_path = '' as $$
declare v text := encode(extensions.gen_random_bytes(32), 'hex'); v_id uuid;
begin
  if not private.is_owner() then raise exception 'Only the owner can do this' using errcode = '42501'; end if;
  select id into v_id from vault.secrets where name = 'automation_secret';
  if v_id is null then perform vault.create_secret(v, 'automation_secret', 'n8n <-> Supabase automation secret');
  else perform vault.update_secret(v_id, v); end if;
  update public.automation_settings set secret_set_at = now() where id;
  insert into public.activity_logs (actor, actor_role, action, target) values (private.actor_name(), 'owner', 'generated a new automation connection key for', 'n8n');
  return v;
end $$;
revoke all on function public.automation_rotate_secret() from public, anon;
grant execute on function public.automation_rotate_secret() to authenticated;

-- only the Edge Function (service role) can read the secret + settings
create or replace function public.automation_runtime() returns jsonb
language sql security definer set search_path = '' as $$
  select to_jsonb(s) || jsonb_build_object('secret', private.vault_get('automation_secret'), 'hook_secret', private.vault_get('whatsapp_hook_secret'))
  from public.automation_settings s where s.id
$$;
revoke all on function public.automation_runtime() from public, anon, authenticated;
grant execute on function public.automation_runtime() to service_role;

-- ---------------------------------------------------------------- enqueue + triggers
create or replace function private.automation_enqueue(p_type text, p_table text, p_id uuid, p_payload jsonb, p_dedupe text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.automation_events (event_type, entity_table, entity_id, payload, dedupe_key)
  values (p_type, p_table, p_id, coalesce(p_payload, '{}'::jsonb), p_dedupe)
  on conflict (dedupe_key) do nothing;
exception when others then
  raise warning 'automation_enqueue failed: %', sqlerrm;   -- never block the business write
end $$;

create or replace function private.automation_capture() returns trigger
language plpgsql security definer set search_path = '' as $$
declare t text := tg_table_name;
begin
  if t = 'enquiries' then
    if tg_op = 'INSERT' then
      perform private.automation_enqueue('enquiry.created', t, new.id, jsonb_build_object('ref', new.ref, 'status', new.status), 'enquiry.created:' || new.id);
    elsif new.employee_id is distinct from old.employee_id and new.employee_id is not null then
      perform private.automation_enqueue('enquiry.assigned', t, new.id, jsonb_build_object('ref', new.ref, 'employee_id', new.employee_id), 'enquiry.assigned:' || new.id || ':' || new.employee_id);
    end if;
  elsif t = 'finance_enquiries' then
    if tg_op = 'INSERT' then
      perform private.automation_enqueue('finance_enquiry.created', t, new.id, jsonb_build_object('ref', new.ref, 'status', new.status), 'finance_enquiry.created:' || new.id);
    else
      if new.status is distinct from old.status then
        perform private.automation_enqueue('finance_enquiry.status', t, new.id, jsonb_build_object('ref', new.ref, 'from', old.status, 'status', new.status), 'finance_enquiry.status:' || new.id || ':' || new.status || ':' || coalesce(old.status::text, ''));
      end if;
      if new.employee_id is distinct from old.employee_id and new.employee_id is not null then
        perform private.automation_enqueue('finance_enquiry.assigned', t, new.id, jsonb_build_object('ref', new.ref, 'employee_id', new.employee_id), 'finance_enquiry.assigned:' || new.id || ':' || new.employee_id);
      end if;
    end if;
  elsif t = 'finance_enquiry_assignments' then
    if new.active and (tg_op = 'INSERT' or not old.active) then
      perform private.automation_enqueue('finance_enquiry.partner_assigned', t, new.id, jsonb_build_object('enquiry_id', new.enquiry_id, 'partner_id', new.partner_id), 'finance_enquiry.partner_assigned:' || new.id || ':' || extract(epoch from new.assigned_at)::bigint);
    end if;
  elsif t = 'finance_enquiry_documents' then
    if new.status = 'requested' and (tg_op = 'INSERT' or old.status is distinct from 'requested') then
      perform private.automation_enqueue('finance_document.requested', t, new.id, jsonb_build_object('enquiry_id', new.enquiry_id), 'finance_document.requested:' || new.id || ':' || extract(epoch from now())::bigint / 3600);
    end if;
  elsif t = 'finance_applications' then
    if tg_op = 'INSERT' then
      perform private.automation_enqueue('finance_application.created', t, new.id, jsonb_build_object('ref', new.ref, 'status', new.status), 'finance_application.created:' || new.id);
    elsif new.status is distinct from old.status then
      perform private.automation_enqueue('finance_application.status', t, new.id, jsonb_build_object('ref', new.ref, 'status', new.status), 'finance_application.status:' || new.id || ':' || new.status || ':' || old.status);
    end if;
  elsif t = 'gold_leads' then
    perform private.automation_enqueue('gold_lead.created', t, new.id, jsonb_build_object('ref', new.ref), 'gold_lead.created:' || new.id);
  elsif t = 'rc_ledger' then
    perform private.automation_enqueue('rc.entry', t, new.id, jsonb_build_object('txn_no', new.txn_no, 'kind', new.kind, 'account_id', new.account_id, 'partner_id', new.partner_id), 'rc.entry:' || new.id);
  end if;
  return null;
exception when others then
  raise warning 'automation_capture failed: %', sqlerrm;
  return null;
end $$;

create trigger automation_enquiries after insert or update of employee_id on public.enquiries for each row execute function private.automation_capture();
create trigger automation_finance_enquiries after insert or update of status, employee_id on public.finance_enquiries for each row execute function private.automation_capture();
create trigger automation_finance_assignments after insert or update of active on public.finance_enquiry_assignments for each row execute function private.automation_capture();
create trigger automation_finance_documents after insert or update of status on public.finance_enquiry_documents for each row execute function private.automation_capture();
create trigger automation_finance_applications after insert or update of status on public.finance_applications for each row execute function private.automation_capture();
create trigger automation_gold_leads after insert on public.gold_leads for each row execute function private.automation_capture();
create trigger automation_rc_ledger after insert on public.rc_ledger for each row execute function private.automation_capture();

-- ---------------------------------------------------------------- recipient helpers (who may see what)
create or replace function private.au_employee(p uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('role', 'employee', 'id', e.id, 'code', e.code, 'name', e.name, 'phone', nullif(e.phone, ''), 'email', nullif(e.email, ''), 'manager_id', e.manager_id)
  from public.employees e where e.id = p and e.status <> 'inactive'
$$;
create or replace function private.au_manager(p uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('role', 'manager', 'id', m.id, 'code', m.code, 'name', m.name, 'phone', nullif(m.phone, ''), 'email', nullif(m.email, ''))
  from public.managers m where m.id = p
$$;
create or replace function private.au_owner() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('role', 'owner', 'id', null, 'name', coalesce(nullif(p.full_name, ''), 'Owner'),
    'phone', nullif((select w.owner_alert_phone from public.whatsapp_settings w where w.id), ''), 'email', nullif(p.email, ''))
  from public.profiles p where p.role = 'owner' and p.is_active limit 1
$$;
create or replace function private.au_customer(p uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('role', 'customer', 'id', c.id, 'name', c.name, 'first_name', split_part(c.name, ' ', 1), 'phone', nullif(c.phone, ''), 'email', nullif(c.email, ''))
  from public.customers c where c.id = p
$$;
-- active members of ONE finance partner only (organisation isolation)
create or replace function private.au_partner_members(p_partner uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('role', 'partner', 'id', pr.id, 'partner_id', m.partner_id, 'name', pr.full_name, 'phone', nullif(pr.phone, ''), 'email', nullif(pr.email, ''))), '[]'::jsonb)
  from public.finance_partner_members m join public.profiles pr on pr.id = m.profile_id
  where m.partner_id = p_partner and m.active and pr.is_active and pr.role = 'bank'
$$;
-- managers the owner gave RC access to for this partner
create or replace function private.au_rc_managers(p_partner uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(private.au_manager(a.manager_id) || jsonb_build_object('can_verify', a.can_verify, 'can_manage_limits', a.can_manage_limits)), '[]'::jsonb)
  from public.rc_access a where a.partner_id = p_partner and a.manager_id is not null
$$;
create or replace function private.au_mask(p text) returns text language sql immutable set search_path = '' as $$
  select case when p is null or p = '' then null
    when position('@' in p) > 0 then left(p, 2) || '•••@' || split_part(p, '@', 2)
    else left(regexp_replace(p, '\D', '', 'g'), 2) || '••••••' || right(regexp_replace(p, '\D', '', 'g'), 3) end
$$;

-- ---------------------------------------------------------------- event context (sent to n8n with the event)
create or replace function public.automation_event_context(p_event uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  ev public.automation_events; s public.automation_settings;
  rec jsonb := '{}'::jsonb; r jsonb := '{}'::jsonb;
  e public.enquiries; fe public.finance_enquiries; fa public.finance_applications; g public.gold_leads; l public.rc_ledger;
  acc public.rc_accounts; fig record; v_partner uuid;
begin
  select * into ev from public.automation_events where id = p_event;
  if not found then return null; end if;
  select * into s from public.automation_settings where id;

  if ev.entity_table = 'enquiries' then
    select * into e from public.enquiries where id = ev.entity_id;
    if not found then return null; end if;
    rec := jsonb_build_object('ref', e.ref, 'type', e.type, 'status', e.status, 'category', e.category, 'created_at', e.created_at,
      'vehicle', (select v.brand || ' ' || v.model from public.vehicles v where v.id = e.vehicle_id), 'link', '/app/employee/enquiries');
    r := jsonb_build_object('customer', private.au_customer(e.customer_id), 'employee', private.au_employee(e.employee_id),
      'manager', private.au_manager(coalesce(e.manager_id, (select manager_id from public.employees where id = e.employee_id))), 'owner', private.au_owner());

  elsif ev.entity_table in ('finance_enquiries', 'finance_enquiry_assignments', 'finance_enquiry_documents') then
    select * into fe from public.finance_enquiries where id = case ev.entity_table when 'finance_enquiries' then ev.entity_id else (ev.payload->>'enquiry_id')::uuid end;
    if not found then return null; end if;
    rec := jsonb_build_object('ref', fe.ref, 'status', fe.status, 'vehicle_category', fe.vehicle_category, 'loan_amount', fe.loan_amount, 'created_at', fe.created_at, 'link', '/app/employee/finance-leads');
    r := jsonb_build_object(
      'customer', jsonb_build_object('role', 'customer', 'id', fe.customer_id, 'name', fe.name, 'first_name', split_part(fe.name, ' ', 1), 'phone', nullif(fe.phone, ''), 'email', nullif(fe.email, '')),
      'employee', private.au_employee(fe.employee_id),
      'manager', private.au_manager((select manager_id from public.employees where id = fe.employee_id)), 'owner', private.au_owner());
    if ev.entity_table = 'finance_enquiry_assignments' then
      select partner_id into v_partner from public.finance_enquiry_assignments where id = ev.entity_id;
      rec := rec || jsonb_build_object('partner_name', (select display_name from public.finance_partners where id = v_partner), 'partner_link', '/app/bank/enquiries');
      -- partner staff see only their own organisation; no customer contact details are sent to them
      r := r || jsonb_build_object('partners', private.au_partner_members(v_partner));
    elsif ev.entity_table = 'finance_enquiry_documents' then
      rec := rec || coalesce((select jsonb_build_object('document', d.label, 'document_note', d.note) from public.finance_enquiry_documents d where d.id = ev.entity_id), '{}'::jsonb);
    end if;

  elsif ev.entity_table = 'finance_applications' then
    select * into fa from public.finance_applications where id = ev.entity_id;
    if not found then return null; end if;
    rec := jsonb_build_object('ref', fa.ref, 'status', fa.status, 'vehicle', fa.vehicle_name, 'loan_amount', fa.loan_amount, 'applied_at', fa.applied_at,
      'lender', (select display_name from public.finance_partners where id = fa.bank_id), 'link', '/app/employee/finance-leads');
    r := jsonb_build_object('customer', private.au_customer(fa.customer_id), 'employee', private.au_employee(fa.employee_id),
      'manager', private.au_manager((select manager_id from public.employees where id = fa.employee_id)), 'owner', private.au_owner());

  elsif ev.entity_table = 'gold_leads' then
    select * into g from public.gold_leads where id = ev.entity_id;
    if not found then return null; end if;
    rec := jsonb_build_object('ref', g.ref, 'status', g.status, 'gold_grams', g.gold_grams, 'loan_amount', g.loan_amount, 'created_at', g.created_at, 'link', '/app/employee/enquiries');
    r := jsonb_build_object('customer', private.au_customer(g.customer_id), 'employee', private.au_employee(g.employee_id),
      'manager', private.au_manager((select manager_id from public.employees where id = g.employee_id)), 'owner', private.au_owner());

  elsif ev.entity_table = 'rc_ledger' then
    select * into l from public.rc_ledger where id = ev.entity_id;
    if not found then return null; end if;
    select * into acc from public.rc_accounts where id = l.account_id;
    select * into fig from private.rc_figures(l.account_id);
    rec := jsonb_build_object('txn_no', l.txn_no, 'kind', l.kind, 'amount', l.amount, 'txn_date', l.txn_date, 'account_name', acc.account_name,
      'partner_name', (select display_name from public.finance_partners where id = l.partner_id), 'limit_before', l.limit_before, 'limit_after', l.limit_after,
      'sanctioned', fig.sanctioned, 'outstanding', fig.outstanding, 'available', fig.available, 'recovered', fig.recovered,
      'pending_recovery', fig.pending_recovery, 'utilization_pct', fig.utilization_pct, 'low_limit_pct', acc.low_limit_pct,
      'is_low', fig.sanctioned > 0 and fig.available <= fig.sanctioned * acc.low_limit_pct / 100,
      'link', '/rc/' || acc.id);
    r := jsonb_build_object('owner', private.au_owner(), 'rc_managers', private.au_rc_managers(l.partner_id), 'partners', private.au_partner_members(l.partner_id));
  else
    return null;
  end if;

  return jsonb_build_object('event_id', ev.id, 'event_type', ev.event_type, 'entity_id', ev.entity_id, 'created_at', ev.created_at,
    'mode', s.mode, 'site_url', s.site_url, 'templates', s.templates, 'payload', ev.payload, 'record', rec, 'recipients', r);
end $$;

-- ---------------------------------------------------------------- scheduled data for n8n
create or replace function public.automation_due_followups() returns jsonb
language sql stable security definer set search_path = '' as $$
  with fu as (
    select f.*, case
      when f.due_at > now() and f.due_at <= now() + interval '30 minutes' then 'upcoming'
      when f.due_at <= now() and f.due_at > now() - interval '2 hours' then 'due'
      when f.due_at <= now() - interval '2 hours' and f.due_at > now() - interval '24 hours' then 'overdue'
      when f.due_at <= now() - interval '24 hours' and f.due_at > now() - interval '7 days' then 'escalation' end as stage
    from public.follow_ups f where f.status in ('scheduled', 'rescheduled')
  ), items as (
    select jsonb_build_object('kind', 'callback', 'stage', fu.stage,
      'dedupe_key', 'fu:' || fu.stage || ':' || fu.id || ':' || extract(epoch from fu.due_at)::bigint,
      'record', jsonb_build_object('follow_up_id', fu.id, 'due_at', fu.due_at, 'priority', fu.priority, 'requirement', fu.requirement, 'next_action', fu.next_action,
        'enquiry_ref', (select ref from public.enquiries where id = fu.enquiry_id), 'link', '/app/employee/follow-ups'),
      'recipients', jsonb_build_object('customer_for_staff', private.au_customer(fu.customer_id) - 'email', 'employee', private.au_employee(fu.employee_id),
        'manager', case when fu.stage = 'escalation' then private.au_manager((select manager_id from public.employees where id = fu.employee_id)) end,
        'owner', case when fu.stage = 'escalation' and (select manager_id from public.employees where id = fu.employee_id) is null then private.au_owner() end)) j
    from fu where fu.stage is not null
    union all
    -- enquiries waiting on the customer with no call for 3 days (one reminder a day)
    select jsonb_build_object('kind', 'customer_pending', 'stage', 'pending',
      'dedupe_key', 'enq-pending:' || e.id || ':' || (now() at time zone 'Asia/Kolkata')::date,
      'record', jsonb_build_object('enquiry_ref', e.ref, 'status', e.status, 'last_activity', greatest(e.created_at, (select max(called_at) from public.call_logs c where c.enquiry_id = e.id)), 'link', '/app/employee/enquiries'),
      'recipients', jsonb_build_object('customer_for_staff', private.au_customer(e.customer_id) - 'email', 'employee', private.au_employee(e.employee_id)))
    from public.enquiries e
    where e.status in ('contacted', 'negotiation', 'pending') and e.employee_id is not null
      and greatest(e.created_at, coalesce((select max(called_at) from public.call_logs c where c.enquiry_id = e.id), e.created_at)) < now() - interval '3 days'
    union all
    -- finance cases waiting on a lender with no status change for 3 days
    select jsonb_build_object('kind', 'bank_pending', 'stage', 'pending',
      'dedupe_key', 'bank-pending:' || fe.id || ':' || (now() at time zone 'Asia/Kolkata')::date,
      'record', jsonb_build_object('enquiry_ref', fe.ref, 'status', fe.status,
        'partners', (select string_agg(p.display_name, ', ') from public.finance_enquiry_assignments a join public.finance_partners p on p.id = a.partner_id where a.enquiry_id = fe.id and a.active),
        'last_update', coalesce((select max(h.created_at) from public.finance_enquiry_status_history h where h.enquiry_id = fe.id), fe.updated_at), 'link', '/app/employee/finance-leads'),
      'recipients', jsonb_build_object('employee', private.au_employee(fe.employee_id), 'owner', private.au_owner()))
    from public.finance_enquiries fe
    where fe.status in ('assigned', 'submitted-to-lender', 'lender-review')
      and coalesce((select max(h.created_at) from public.finance_enquiry_status_history h where h.enquiry_id = fe.id), fe.updated_at) < now() - interval '3 days'
  )
  select jsonb_build_object('generated_at', now(), 'mode', (select mode from public.automation_settings where id), 'site_url', (select site_url from public.automation_settings where id),
    'templates', (select templates from public.automation_settings where id), 'items', coalesce(jsonb_agg(j), '[]'::jsonb))
  from (select j from items limit 300) x
$$;

create or replace function public.automation_daily_report(p_day date default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  d date := coalesce(p_day, (now() at time zone 'Asia/Kolkata')::date);
  t0 timestamptz := d::timestamp at time zone 'Asia/Kolkata';
  t1 timestamptz := (d + 1)::timestamp at time zone 'Asia/Kolkata';
  rows jsonb;
begin
  select coalesce(jsonb_agg(x order by x->>'code'), '[]'::jsonb) into rows from (
    select jsonb_build_object(
      'employee_id', e.id, 'code', e.code, 'name', e.name, 'manager_id', e.manager_id,
      'enquiries', (select count(*) from public.enquiries q where q.employee_id = e.id and q.created_at >= t0 and q.created_at < t1),
      'calls', (select count(*) from public.call_logs c where c.employee_id = e.id and c.called_at >= t0 and c.called_at < t1),
      'calls_connected', (select count(*) from public.call_logs c where c.employee_id = e.id and c.outcome = 'connected' and c.called_at >= t0 and c.called_at < t1),
      'followups_completed', (select count(*) from public.follow_ups f where f.employee_id = e.id and f.status = 'completed' and f.due_at >= t0 and f.due_at < t1),
      'followups_pending', (select count(*) from public.follow_ups f where f.employee_id = e.id and f.status in ('scheduled', 'rescheduled') and f.due_at >= now()),
      'callbacks_overdue', (select count(*) from public.follow_ups f where f.employee_id = e.id and f.status in ('scheduled', 'rescheduled') and f.due_at < now()),
      'finance_handled', (select count(*) from public.finance_enquiries f where f.employee_id = e.id and f.updated_at >= t0 and f.updated_at < t1)
                       + (select count(distinct h.application_id) from public.finance_status_history h join public.finance_applications a on a.id = h.application_id where a.employee_id = e.id and h.created_at >= t0 and h.created_at < t1),
      'finance_approved', (select count(*) from public.finance_enquiries f where f.employee_id = e.id and f.status in ('approved', 'disbursed'))
                        + (select count(*) from public.finance_applications a where a.employee_id = e.id and a.status in ('approved', 'completed')),
      'finance_rejected', (select count(*) from public.finance_enquiries f where f.employee_id = e.id and f.status = 'rejected')
                        + (select count(*) from public.finance_applications a where a.employee_id = e.id and a.status = 'rejected'),
      'finance_pending', (select count(*) from public.finance_enquiries f where f.employee_id = e.id and f.status not in ('approved', 'disbursed', 'rejected', 'closed'))
                       + (select count(*) from public.finance_applications a where a.employee_id = e.id and a.status in ('submitted', 'under-review', 'documents-required'))
    ) x
    from public.employees e where e.status <> 'inactive'
  ) s;

  return jsonb_build_object(
    'day', d, 'generated_at', now(), 'mode', (select mode from public.automation_settings where id), 'site_url', (select site_url from public.automation_settings where id),
    'dedupe_day', to_char(d, 'YYYY-MM-DD'),
    'employees', rows,
    'recipients', jsonb_build_object(
      'owner', private.au_owner(),
      -- each manager receives only their own team
      'managers', (select coalesce(jsonb_agg(private.au_manager(m.id) || jsonb_build_object('employee_ids', (select coalesce(jsonb_agg(e.id), '[]'::jsonb) from public.employees e where e.manager_id = m.id and e.status <> 'inactive'))), '[]'::jsonb) from public.managers m)
    ));
end $$;

create or replace function public.automation_rc_alerts() returns jsonb
language sql stable security definer set search_path = '' as $$
  with a as (
    select acc.*, f.*, p.display_name as partner_name,
      case when acc.valid_to is null then null else acc.valid_to - (now() at time zone 'Asia/Kolkata')::date end as days_left
    from public.rc_accounts acc cross join lateral private.rc_figures(acc.id) f join public.finance_partners p on p.id = acc.partner_id
    where acc.status <> 'closed'
  )
  select jsonb_build_object('generated_at', now(), 'mode', (select mode from public.automation_settings where id), 'site_url', (select site_url from public.automation_settings where id),
    'templates', (select templates from public.automation_settings where id),
    'items', coalesce(jsonb_agg(jsonb_build_object(
      'dedupe_key', 'rc-daily:' || a.id || ':' || (now() at time zone 'Asia/Kolkata')::date,
      'record', jsonb_build_object('account_id', a.id, 'account_name', a.account_name, 'partner_id', a.partner_id, 'partner_name', a.partner_name,
        'sanctioned', a.sanctioned, 'outstanding', a.outstanding, 'available', a.available, 'recovered', a.recovered, 'pending_recovery', a.pending_recovery,
        'utilization_pct', a.utilization_pct, 'low_limit_pct', a.low_limit_pct, 'valid_to', a.valid_to, 'days_left', a.days_left,
        'is_low', a.sanctioned > 0 and a.available <= a.sanctioned * a.low_limit_pct / 100,
        'is_expiring', a.days_left is not null and a.days_left between 0 and 30, 'is_expired', a.days_left is not null and a.days_left < 0,
        'has_pending_recovery', a.pending_recovery > 0, 'link', '/rc/' || a.id),
      'recipients', jsonb_build_object('owner', private.au_owner(), 'rc_managers', private.au_rc_managers(a.partner_id), 'partners', private.au_partner_members(a.partner_id))
    )), '[]'::jsonb))
  from a
  where (a.sanctioned > 0 and a.available <= a.sanctioned * a.low_limit_pct / 100) or (a.days_left is not null and a.days_left <= 30) or a.pending_recovery > 0
$$;

-- ---------------------------------------------------------------- delivery claim (idempotency + test mode)
-- items: [{dedupe_key, channel, recipient_role, recipient_id, to, template, subject, title, body, link, event_id}]
-- returns each item with delivery_id and action: duplicate | test | send | done
create or replace function public.automation_claim(p_workflow text, p_items jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  s public.automation_settings; it jsonb; out jsonb := '[]'::jsonb; v_id uuid; v_to text; v_test boolean; v_status text; v_action text;
  v_role public.app_role; v_rid uuid; v_to_real text;
begin
  select * into s from public.automation_settings where id;
  for it in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) loop
    v_id := null;
    v_test := s.mode = 'test';
    v_to := nullif(it->>'to', '');
    if v_to is null and it->>'recipient_role' = 'owner' then   -- owner contact comes from Supabase, n8n does not need it
      v_to := case it->>'channel' when 'whatsapp' then private.au_owner()->>'phone' when 'email' then private.au_owner()->>'email' end;
    end if;
    v_to_real := v_to;
    if v_test then
      v_to := case it->>'channel' when 'whatsapp' then s.test_phone when 'email' then s.test_email else null end;
    end if;
    v_action := case when it->>'channel' = 'in_app' then (case when v_test then 'test' else 'done' end)
                     when v_to is null then (case when v_test then 'test' else 'skip' end) else 'send' end;
    v_status := case v_action when 'test' then 'test' when 'skip' then 'skipped' when 'done' then 'sent' else 'queued' end;
    insert into public.automation_deliveries (event_id, workflow, channel, recipient_role, recipient_id, recipient_ref, template, subject, is_test, status, error, dedupe_key)
    values (nullif(it->>'event_id', '')::uuid, p_workflow, it->>'channel', it->>'recipient_role', nullif(it->>'recipient_id', '')::uuid,
            private.au_mask(v_to_real), it->>'template', left(it->>'subject', 200), v_test, v_status,
            case when v_action = 'skip' then 'No ' || (it->>'channel') || ' contact saved for this person' end,
            it->>'dedupe_key')
    on conflict (dedupe_key) do nothing returning id into v_id;
    if v_id is null then
      out := out || jsonb_build_array((it - 'to') || jsonb_build_object('action', 'duplicate'));
      continue;
    end if;
    if v_action = 'done' then   -- in-app notification, written straight into the existing notifications table
      v_role := (case it->>'recipient_role' when 'partner' then 'bank' else it->>'recipient_role' end)::public.app_role;
      v_rid := case when it->>'recipient_role' = 'partner' then nullif(it->>'partner_id', '')::uuid else nullif(it->>'recipient_id', '')::uuid end;
      perform private.notify(v_role, v_rid, left(coalesce(it->>'title', 'Reminder'), 120), left(coalesce(it->>'body', ''), 500),
        coalesce(nullif(it->>'kind', ''), 'alert')::public.notification_kind, it->>'link');
    end if;
    out := out || jsonb_build_array((it - 'to') || jsonb_build_object('delivery_id', v_id, 'action', v_action, 'is_test', v_test) || case when v_action = 'send' then jsonb_build_object('to', v_to) else '{}'::jsonb end);
  end loop;
  return out;
end $$;

create or replace function public.automation_result(p_delivery uuid, p_status text, p_provider text default null, p_error text default null) returns void
language sql security definer set search_path = '' as $$
  update public.automation_deliveries set status = p_status, provider_id = coalesce(p_provider, provider_id), error = left(p_error, 500), updated_at = now()
  where id = p_delivery and p_status in ('sent', 'delivered', 'failed', 'skipped')
$$;

create or replace function public.automation_log_run(p jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into public.automation_runs (workflow, execution_id, status, finished_at, summary, error)
  values (left(p->>'workflow', 80), left(coalesce(p->>'execution_id', gen_random_uuid()::text), 80), p->>'status',
          case when p->>'status' <> 'running' then now() end, p->'summary', left(p->>'error', 1000))
  on conflict (workflow, execution_id) do update set status = excluded.status, finished_at = excluded.finished_at,
    summary = coalesce(excluded.summary, public.automation_runs.summary), error = excluded.error
$$;

-- dispatcher lease: take due events, push their next attempt 5 minutes out (no double sends when two dispatchers overlap)
create or replace function public.automation_take_events(p_limit int default 20) returns setof public.automation_events
language sql security definer set search_path = '' as $$
  update public.automation_events e set next_attempt_at = now() + interval '5 minutes'
  where e.id in (select id from public.automation_events where status = 'pending' and next_attempt_at <= now() order by created_at limit p_limit for update skip locked)
  returning e.*
$$;
create or replace function public.automation_mark_event(p_event uuid, p_ok boolean, p_error text default null, p_skip boolean default false) returns void
language sql security definer set search_path = '' as $$
  update public.automation_events set
    status = case when p_skip then 'skipped' when p_ok then 'sent' when attempts + 1 >= 6 then 'failed' else 'pending' end,
    attempts = attempts + case when p_ok or p_skip then 0 else 1 end,
    sent_at = case when p_ok then now() else sent_at end,
    last_error = case when p_ok then null else left(p_error, 500) end,
    next_attempt_at = case when p_ok or p_skip then next_attempt_at else now() + make_interval(mins => power(2, attempts + 1)::int) end
  where id = p_event
$$;

-- owner dashboard summary
create or replace function public.automation_health() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_owner() then raise exception 'Only the owner can see this' using errcode = '42501'; end if;
  return jsonb_build_object(
    'events_pending', (select count(*) from public.automation_events where status = 'pending'),
    'events_failed', (select count(*) from public.automation_events where status = 'failed'),
    'deliveries', (select coalesce(jsonb_object_agg(k, n), '{}'::jsonb) from (select channel || ':' || status k, count(*) n from public.automation_deliveries where created_at > now() - interval '7 days' group by 1) x),
    'workflows', (select coalesce(jsonb_agg(w), '[]'::jsonb) from (
      select jsonb_build_object('workflow', r.workflow,
        'last_success', max(r.finished_at) filter (where r.status = 'success'),
        'last_error', max(r.finished_at) filter (where r.status = 'error'),
        'last_error_text', (select r2.error from public.automation_runs r2 where r2.workflow = r.workflow and r2.status = 'error' order by r2.finished_at desc nulls last limit 1),
        'runs_24h', count(*) filter (where r.started_at > now() - interval '24 hours'),
        'errors_24h', count(*) filter (where r.status = 'error' and r.started_at > now() - interval '24 hours')) w
      from public.automation_runs r group by r.workflow) y),
    'reminders_pending', (select count(*) from public.follow_ups where status in ('scheduled', 'rescheduled') and due_at <= now() + interval '30 minutes'),
    'whatsapp_enabled', (select enabled from public.whatsapp_settings where id),
    'secret_set', (select secret_set_at is not null from public.automation_settings where id));
end $$;

-- only the service role (Edge Function) may call the n8n-facing functions
do $$ declare f text; begin
  foreach f in array array['automation_event_context(uuid)', 'automation_due_followups()', 'automation_daily_report(date)', 'automation_rc_alerts()',
    'automation_claim(text, jsonb)', 'automation_result(uuid, text, text, text)', 'automation_log_run(jsonb)', 'automation_take_events(integer)',
    'automation_mark_event(uuid, boolean, text, boolean)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;
revoke all on function public.automation_health() from public, anon;
grant execute on function public.automation_health() to authenticated;

-- ---------------------------------------------------------------- dispatcher kick (every minute, only when there is work)
create or replace function private.automation_kick() returns void
language plpgsql security definer set search_path = '' as $$
declare v_secret text := private.vault_get('automation_secret');
begin
  if v_secret is null or (select n8n_webhook_url from public.automation_settings where id) is null then return; end if;
  if not exists (select 1 from public.automation_events where status = 'pending' and next_attempt_at <= now()) then return; end if;
  perform net.http_post(
    url := 'https://hmvigwwbphxphrhbyjxn.supabase.co/functions/v1/automation/dispatch',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-lw-automation', v_secret),
    body := '{}'::jsonb);
end $$;
select cron.schedule('automation-dispatch', '* * * * *', 'select private.automation_kick()');

-- =====================================================================
-- WhatsApp Cloud API
--  * whatsapp_settings  – one row of non-secret configuration (owner only)
--  * whatsapp_messages  – log of every message sent / received
--  * access token & app secret are stored encrypted in Supabase Vault and
--    can only be written by the owner (never read back by the website)
--  * database triggers ask the `whatsapp` Edge Function to send the
--    customer / owner notifications through pg_net
-- =====================================================================

create extension if not exists pg_net with schema extensions;

-- ---------------------------------------------------------------- settings
create table if not exists public.whatsapp_settings (
  id boolean primary key default true check (id),
  enabled boolean not null default false,
  phone_number_id text,
  business_account_id text,
  display_phone text,
  owner_alert_phone text,
  language text not null default 'en',
  api_version text not null default 'v21.0',
  notify_enquiry boolean not null default true,
  notify_finance boolean not null default true,
  notify_service boolean not null default true,
  notify_gold boolean not null default true,
  notify_owner boolean not null default true,
  templates jsonb not null default jsonb_build_object(
    'enquiry', 'enquiry_received',
    'finance', 'finance_status_update',
    'service', 'service_booking_received',
    'gold', 'gold_loan_received',
    'owner', 'new_lead_alert',
    'test', 'hello_world'
  ),
  token_hint text,
  token_set_at timestamptz,
  app_secret_set boolean not null default false,
  verify_token text not null default encode(extensions.gen_random_bytes(18), 'hex'),
  last_check_at timestamptz,
  last_check_ok boolean,
  last_check_message text,
  updated_at timestamptz not null default now()
);
insert into public.whatsapp_settings (id) values (true) on conflict (id) do nothing;

alter table public.whatsapp_settings enable row level security;
drop policy if exists "whatsapp settings: owner reads" on public.whatsapp_settings;
create policy "whatsapp settings: owner reads" on public.whatsapp_settings for select to authenticated using ((select private.is_owner()));
drop policy if exists "whatsapp settings: owner updates" on public.whatsapp_settings;
create policy "whatsapp settings: owner updates" on public.whatsapp_settings for update to authenticated using ((select private.is_owner())) with check ((select private.is_owner()));

-- the owner may not overwrite fields that only the server maintains
create or replace function private.guard_whatsapp_settings()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is not null and current_setting('lw.system', true) is distinct from 'on' then
    new.token_hint := old.token_hint; new.token_set_at := old.token_set_at; new.app_secret_set := old.app_secret_set;
    new.verify_token := old.verify_token; new.last_check_at := old.last_check_at; new.last_check_ok := old.last_check_ok; new.last_check_message := old.last_check_message;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists whatsapp_settings_guard on public.whatsapp_settings;
create trigger whatsapp_settings_guard before update on public.whatsapp_settings for each row execute function private.guard_whatsapp_settings();

-- ---------------------------------------------------------------- message log
create table if not exists public.whatsapp_messages (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  direction text not null default 'out' check (direction in ('out', 'in')),
  phone text not null,
  kind text not null default 'template' check (kind in ('template', 'text', 'other')),
  template text,
  body text,
  event text,
  related_type text,
  related_id uuid,
  customer_id uuid references public.customers (id) on delete set null,
  status text not null default 'queued' check (status in ('queued', 'sent', 'delivered', 'read', 'failed', 'received', 'skipped')),
  wamid text unique,
  error text,
  updated_at timestamptz not null default now()
);
create index if not exists whatsapp_messages_created_idx on public.whatsapp_messages (created_at desc);
create index if not exists whatsapp_messages_customer_idx on public.whatsapp_messages (customer_id);
-- one automatic message per record and event (a resent trigger never double-sends)
create unique index if not exists whatsapp_messages_once_idx on public.whatsapp_messages (event, related_id, phone) where related_id is not null and event is not null;

alter table public.whatsapp_messages enable row level security;
drop policy if exists "whatsapp log: owner reads" on public.whatsapp_messages;
create policy "whatsapp log: owner reads" on public.whatsapp_messages for select to authenticated using ((select private.is_owner()));

-- ---------------------------------------------------------------- secrets (Vault)
create or replace function private.vault_put(p_name text, p_value text, p_desc text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  select id into v_id from vault.secrets where name = p_name;
  if v_id is null then perform vault.create_secret(p_value, p_name, p_desc);
  else perform vault.update_secret(v_id, p_value, p_name, p_desc); end if;
end $$;

create or replace function private.vault_get(p_name text)
returns text language sql security definer set search_path = '' as $$
  select decrypted_secret from vault.decrypted_secrets where name = p_name limit 1
$$;

-- shared secret between the database triggers and the Edge Function
do $$ begin
  if private.vault_get('whatsapp_hook_secret') is null then
    perform private.vault_put('whatsapp_hook_secret', encode(extensions.gen_random_bytes(32), 'hex'), 'Lovewanshi: signs WhatsApp notify calls from the database');
  end if;
end $$;

/** Owner saves (or clears) the WhatsApp access token. Only the last 4 characters are kept readable. */
create or replace function public.set_whatsapp_token(p_token text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_token text := trim(coalesce(p_token, ''));
begin
  if not private.is_owner() then raise exception 'Only the owner can change WhatsApp settings' using errcode = '42501'; end if;
  if v_token = '' then
    delete from vault.secrets where name = 'whatsapp_access_token';
    perform set_config('lw.system', 'on', true);
    update public.whatsapp_settings set token_hint = null, token_set_at = null, enabled = false, last_check_ok = null, last_check_message = null where id;
    return;
  end if;
  if char_length(v_token) < 40 or v_token ~ '\s' then raise exception 'That does not look like a WhatsApp access token' using errcode = '22023'; end if;
  perform private.vault_put('whatsapp_access_token', v_token, 'Lovewanshi: WhatsApp Cloud API access token');
  perform set_config('lw.system', 'on', true);
  update public.whatsapp_settings set token_hint = right(v_token, 4), token_set_at = now(), last_check_ok = null, last_check_message = null where id;
end $$;

/** Owner saves (or clears) the Meta app secret used to verify webhook signatures. */
create or replace function public.set_whatsapp_app_secret(p_secret text)
returns void language plpgsql security definer set search_path = '' as $$
declare v text := trim(coalesce(p_secret, ''));
begin
  if not private.is_owner() then raise exception 'Only the owner can change WhatsApp settings' using errcode = '42501'; end if;
  if v = '' then delete from vault.secrets where name = 'whatsapp_app_secret';
  else
    if v !~ '^[0-9a-f]{32}$' then raise exception 'The app secret is a 32-character code from Meta App settings' using errcode = '22023'; end if;
    perform private.vault_put('whatsapp_app_secret', v, 'Lovewanshi: Meta app secret for webhook signatures');
  end if;
  perform set_config('lw.system', 'on', true);
  update public.whatsapp_settings set app_secret_set = (v <> '') where id;
end $$;

/** Everything the Edge Function needs, secrets included. Callable only with the service role key. */
create or replace function public.whatsapp_runtime_config()
returns jsonb language sql security definer set search_path = '' as $$
  select to_jsonb(s) || jsonb_build_object(
    'access_token', private.vault_get('whatsapp_access_token'),
    'app_secret', private.vault_get('whatsapp_app_secret'),
    'hook_secret', private.vault_get('whatsapp_hook_secret'))
  from public.whatsapp_settings s where s.id
$$;

/** Lets the Edge Function record connection checks without the owner guard resetting them. */
create or replace function public.whatsapp_record_check(p_ok boolean, p_message text, p_display_phone text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('lw.system', 'on', true);
  update public.whatsapp_settings set last_check_at = now(), last_check_ok = p_ok, last_check_message = left(p_message, 300),
    display_phone = coalesce(p_display_phone, display_phone) where id;
end $$;

revoke all on function public.set_whatsapp_token(text) from public, anon;
revoke all on function public.set_whatsapp_app_secret(text) from public, anon;
grant execute on function public.set_whatsapp_token(text) to authenticated;
grant execute on function public.set_whatsapp_app_secret(text) to authenticated;
revoke all on function public.whatsapp_runtime_config() from public, anon, authenticated;
revoke all on function public.whatsapp_record_check(boolean, text, text) from public, anon, authenticated;
grant execute on function public.whatsapp_runtime_config() to service_role;
grant execute on function public.whatsapp_record_check(boolean, text, text) to service_role;
revoke all on function private.vault_get(text) from public, anon, authenticated;
revoke all on function private.vault_put(text, text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------- automatic notifications
create or replace function private.queue_whatsapp()
returns trigger language plpgsql security definer set search_path = '' as $$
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
end $$;

drop trigger if exists whatsapp_enquiry on public.enquiries;
create trigger whatsapp_enquiry after insert on public.enquiries for each row execute function private.queue_whatsapp('enquiry');
drop trigger if exists whatsapp_finance_new on public.finance_applications;
create trigger whatsapp_finance_new after insert on public.finance_applications for each row execute function private.queue_whatsapp('finance');
drop trigger if exists whatsapp_finance_status on public.finance_applications;
create trigger whatsapp_finance_status after update of status on public.finance_applications for each row execute function private.queue_whatsapp('finance');
drop trigger if exists whatsapp_service on public.service_requests;
create trigger whatsapp_service after insert on public.service_requests for each row execute function private.queue_whatsapp('service');
drop trigger if exists whatsapp_gold on public.gold_leads;
create trigger whatsapp_gold after insert on public.gold_leads for each row execute function private.queue_whatsapp('gold');

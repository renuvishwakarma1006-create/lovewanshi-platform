-- Automation hardening (no client details needed):
--   1. WhatsApp delivery receipts from Meta update the matching automation message (delivered / failed)
--   2. Watchdog inside Supabase: if n8n stops running (so its own Error Monitor cannot fire),
--      the owner gets an in-app alert. Runs hourly; one alert per problem per day.
--   3. Housekeeping: old automation logs are removed so the tables stay small.

-- 1 ---------------------------------------------------------------- WhatsApp receipts
create or replace function private.automation_wa_status() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.wamid is not null and new.status in ('delivered', 'read', 'failed') and new.status is distinct from old.status then
    update public.automation_deliveries
       set status = case when new.status = 'failed' then 'failed' else 'delivered' end,
           error = case when new.status = 'failed' then left(coalesce(new.error, 'WhatsApp reported a failure'), 500) else error end,
           updated_at = now()
     where channel = 'whatsapp' and provider_id = new.wamid and status in ('sent', 'delivered');
  end if;
  return null;
exception when others then
  raise warning 'automation_wa_status failed: %', sqlerrm;
  return null;
end $$;
create trigger automation_wa_status after update of status on public.whatsapp_messages for each row execute function private.automation_wa_status();
create index if not exists automation_deliveries_provider_idx on public.automation_deliveries (provider_id) where provider_id is not null;

-- 2 ---------------------------------------------------------------- watchdog
create or replace function private.automation_watchdog() returns int
language plpgsql security definer set search_path = '' as $$
declare
  s public.automation_settings;
  ist timestamp := now() at time zone 'Asia/Kolkata';
  day text := to_char(ist, 'YYYY-MM-DD');
  issues jsonb := '[]'::jsonb;
  it jsonb; v_id uuid; sent int := 0;
  last_ok timestamptz;
begin
  select * into s from public.automation_settings where id;
  -- only once the automations are connected (key + n8n address)
  if s.secret_set_at is null or s.n8n_webhook_url is null then return 0; end if;

  -- events not reaching n8n
  if exists (select 1 from public.automation_events where status = 'pending' and created_at < now() - interval '20 minutes') then
    issues := issues || jsonb_build_array(jsonb_build_array('events-stuck', 'Website events are not reaching n8n', 'Some events have waited more than 20 minutes. Check that the n8n workflows are published and the connection key is correct.'));
  end if;
  if exists (select 1 from public.automation_events where status = 'failed' and created_at > now() - interval '1 day') then
    issues := issues || jsonb_build_array(jsonb_build_array('events-failed', 'Some automation events failed', 'n8n refused or did not answer 6 times in a row. Open Owner → Automation for the error.'));
  end if;

  -- follow-up reminders run every 15 minutes, 8 AM–9 PM IST
  if ist::time between '09:00' and '21:00' then
    select max(finished_at) into last_ok from public.automation_runs where workflow = 'Customer Follow-up Reminders' and status = 'success';
    if last_ok is null or last_ok < now() - interval '75 minutes' then
      issues := issues || jsonb_build_array(jsonb_build_array('followups', 'Follow-up reminders have stopped', 'The reminder workflow has not run for over an hour. Check that n8n is running and the workflow is published.'));
    end if;
  end if;
  -- daily report at 8 PM IST
  if ist::time >= '21:00' then
    select max(finished_at) into last_ok from public.automation_runs where workflow = 'Daily Employee Performance Reports' and status = 'success';
    if last_ok is null or last_ok < (date_trunc('day', ist) + interval '19 hours 30 minutes') at time zone 'Asia/Kolkata' then
      issues := issues || jsonb_build_array(jsonb_build_array('daily-report', 'Today''s performance report did not run', 'The 8 PM report workflow did not finish today. Check n8n.'));
    end if;
  end if;
  -- RC alerts at 9:15 AM IST
  if ist::time >= '10:30' then
    select max(finished_at) into last_ok from public.automation_runs where workflow = 'RC Limit Alerts' and status = 'success';
    if last_ok is null or last_ok < (date_trunc('day', ist) + interval '9 hours') at time zone 'Asia/Kolkata' then
      issues := issues || jsonb_build_array(jsonb_build_array('rc-alerts', 'Today''s RC limit check did not run', 'The 9:15 AM RC alert workflow did not finish today. Check n8n.'));
    end if;
  end if;

  for it in select * from jsonb_array_elements(issues) loop
    v_id := null;
    insert into public.automation_deliveries (workflow, channel, recipient_role, status, subject, dedupe_key, error)
    values ('Supabase Watchdog', 'in_app', 'owner', 'sent', it->>1, 'watchdog:' || (it->>0) || ':' || day, it->>2)
    on conflict (dedupe_key) do nothing returning id into v_id;
    if v_id is not null then
      perform private.notify('owner', null, it->>1, it->>2, 'alert', '/app/owner/automation');
      sent := sent + 1;
    end if;
  end loop;
  return sent;
end $$;
select cron.schedule('automation-watchdog', '5 * * * *', 'select private.automation_watchdog()');

-- 3 ---------------------------------------------------------------- housekeeping
create or replace function private.automation_cleanup() returns void
language sql security definer set search_path = '' as $$
  delete from public.automation_deliveries where created_at < now() - interval '180 days';
  delete from public.automation_runs where started_at < now() - interval '90 days';
  delete from public.automation_events where status in ('sent', 'skipped') and created_at < now() - interval '90 days';
$$;
select cron.schedule('automation-cleanup', '15 22 * * *', 'select private.automation_cleanup()');   -- 3:45 AM IST

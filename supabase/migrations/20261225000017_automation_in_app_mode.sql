-- Third automation mode: 'in_app' = in-app notifications reach staff for real,
-- email and WhatsApp stay off (recorded as skipped) until those channels are connected.
alter table public.automation_settings drop constraint automation_settings_mode_check;
alter table public.automation_settings add constraint automation_settings_mode_check check (mode in ('test', 'in_app', 'live'));

create or replace function public.automation_claim(p_workflow text, p_items jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  s public.automation_settings; it jsonb; out jsonb := '[]'::jsonb; v_id uuid; v_to text; v_test boolean; v_status text; v_action text;
  v_role public.app_role; v_rid uuid; v_to_real text; v_off boolean;
begin
  select * into s from public.automation_settings where id;
  for it in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) loop
    v_id := null;
    v_test := s.mode = 'test';
    v_off := s.mode = 'in_app' and it->>'channel' in ('whatsapp', 'email');   -- channel not switched on yet
    v_to := nullif(it->>'to', '');
    if v_to is null and it->>'recipient_role' = 'owner' then   -- owner contact comes from Supabase, n8n does not need it
      v_to := case it->>'channel' when 'whatsapp' then private.au_owner()->>'phone' when 'email' then private.au_owner()->>'email' end;
    end if;
    v_to_real := v_to;
    if v_test then
      v_to := case it->>'channel' when 'whatsapp' then s.test_phone when 'email' then s.test_email else null end;
    end if;
    v_action := case when v_off then 'skip'
                     when it->>'channel' = 'in_app' then (case when v_test then 'test' else 'done' end)
                     when v_to is null then (case when v_test then 'test' else 'skip' end) else 'send' end;
    v_status := case v_action when 'test' then 'test' when 'skip' then 'skipped' when 'done' then 'sent' else 'queued' end;
    insert into public.automation_deliveries (event_id, workflow, channel, recipient_role, recipient_id, recipient_ref, template, subject, is_test, status, error, dedupe_key)
    values (nullif(it->>'event_id', '')::uuid, p_workflow, it->>'channel', it->>'recipient_role', nullif(it->>'recipient_id', '')::uuid,
            private.au_mask(v_to_real), it->>'template', left(it->>'subject', 200), v_test, v_status,
            case when v_off then initcap(it->>'channel') || ' is not switched on yet (in-app only mode)'
                 when v_action = 'skip' then 'No ' || (it->>'channel') || ' contact saved for this person' end,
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
revoke all on function public.automation_claim(text, jsonb) from public, anon, authenticated;
grant execute on function public.automation_claim(text, jsonb) to service_role;

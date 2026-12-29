-- =====================================================================
-- APPLIED to production on 29 December 2026. Review: docs/SECURITY_PEAK.md
-- Apply after 20261227000022_public_form_protection.sql, 20261227000023_rc_amount_validation.sql and
-- 20261228000028_owner_two_step.sql.
--
--   1. Table rights: visitors who are not signed in keep "read" on the 12 public catalogue tables and nothing
--      else. Signed-in people lose only rights that no access rule ever allowed them to use. New tables start
--      closed to visitors.
--   2. An unused door is closed: nobody adds rows to the old finance_applications table by hand any more
--      (no page does; new requests are finance_enquiries). Its rows stay readable as before.
--   3. RC limits: taking back a change of the sanctioned limit needs the "manage limits" right, like the change
--      itself. Until now the "verify" right was enough. Recoveries and utilisations are corrected as before.
--   4. The owner's page "Security": security_overview() (owner only) and a message to the owner when a Staff ID
--      is paused after wrong passwords, at most one per Staff ID in 6 hours.
--   5. Website forms: the limit per internet connection (30 requests an hour, 120 a day) is switched on. It has
--      only been counting so far. The other limits stay as they are.
--   6. The sign-in history of staff is kept for 180 days.
--
--   * No customer, enquiry, sale, finance or RC row is changed. No access rule is loosened.
--
-- Rollback: supabase/proposed/rollback/20261229000033_security_hardening.sql
-- =====================================================================
begin;
set local lock_timeout = '5s';
do $$ begin
  if to_regclass('private.form_guard') is null or to_regprocedure('private.second_step_ok()') is null or to_regprocedure('private.rc_amount_ok(numeric)') is null then
    raise exception 'Apply 20261227000022, 20261227000023 and 20261228000028 first';
  end if;
end $$;

-- ---------------------------------------------------------------- 1. table rights
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
grant select on public.vehicles, public.reviews, public.settings, public.service_categories, public.service_catalog, public.service_catalog_models,
  public.service_packages, public.spare_part_categories, public.spare_parts, public.spare_part_compatibility, public.vehicle_brands, public.vehicle_models to anon;

revoke truncate, trigger, references on all tables in schema public from authenticated;
revoke all on public.staff_login_attempts, public.service_track_attempts from authenticated;
revoke insert on public.automation_deliveries, public.automation_events, public.automation_runs, public.automation_settings, public.call_logs, public.finance_applications,
  public.finance_audit_log, public.finance_enquiries, public.finance_enquiry_assignments, public.finance_enquiry_preferences, public.finance_enquiry_status_history,
  public.finance_partner_member_requests, public.finance_partner_members, public.finance_partner_verifications, public.finance_status_history, public.gold_leads,
  public.profiles, public.rc_access, public.rc_accounts, public.rc_ledger, public.reviews, public.service_bookings, public.service_feedback, public.service_quotations,
  public.settings, public.spare_part_enquiries, public.whatsapp_messages, public.whatsapp_settings from authenticated;
revoke update on public.activity_logs, public.automation_deliveries, public.automation_events, public.automation_runs, public.call_logs, public.finance_audit_log,
  public.finance_enquiry_preferences, public.finance_enquiry_status_history, public.finance_notes, public.finance_partner_member_requests, public.finance_partner_members,
  public.finance_partner_verifications, public.finance_status_history, public.interactions, public.negotiation_notes, public.rc_access, public.rc_accounts, public.rc_ledger,
  public.saved_vehicles, public.service_booking_events, public.service_quotations, public.whatsapp_messages from authenticated;
revoke delete on public.activity_logs, public.automation_deliveries, public.automation_events, public.automation_runs, public.automation_settings, public.call_logs,
  public.finance_applications, public.finance_audit_log, public.finance_documents, public.finance_enquiry_assignments, public.finance_enquiry_documents,
  public.finance_enquiry_preferences, public.finance_enquiry_status_history, public.finance_notes, public.finance_partner_member_requests, public.finance_partner_members,
  public.finance_partner_verifications, public.finance_status_history, public.gold_leads, public.interactions, public.negotiation_notes, public.profiles, public.rc_access,
  public.rc_accounts, public.rc_ledger, public.service_booking_events, public.service_quotations, public.settings, public.whatsapp_messages, public.whatsapp_settings from authenticated;

-- new tables start closed to visitors; a table the website shows to everyone needs its own grant
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;
alter default privileges in schema public revoke truncate, trigger, references on tables from authenticated;
do $$ begin
  if current_setting('server_version_num')::int >= 170000 then  -- the right to run maintenance exists since PostgreSQL 17
    execute 'revoke maintain on all tables in schema public from authenticated';
    execute 'alter default privileges in schema public revoke maintain on tables from authenticated';
  end if;
end $$;

-- ---------------------------------------------------------------- 2. the old finance table
drop policy "staff create finance applications" on public.finance_applications;

-- ---------------------------------------------------------------- 3. RC limits
create function private.guard_rc_limit_reversal() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.kind = 'reversal' and not private.rc_can_manage_limits(new.partner_id)
    and exists (select 1 from public.rc_ledger p where p.id = new.parent_id and p.kind in ('initial_limit', 'limit_enhancement', 'limit_reduction', 'limit_renewal')) then
    raise exception 'Only the owner or a manager authorised to manage limits can change the sanctioned limit' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function private.guard_rc_limit_reversal() from public;
create trigger rc_ledger_limit_reversal before insert on public.rc_ledger for each row when (new.kind = 'reversal') execute function private.guard_rc_limit_reversal();

-- ---------------------------------------------------------------- 4. the owner's page "Security"
/** Who signed in, wrong passwords and two-step login of the staff. No addresses, passwords or keys. */
create function public.security_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_owner() then raise exception 'Only the owner can see this' using errcode = '42501'; end if;
  return jsonb_build_object(
    'staff', coalesce((select jsonb_agg(jsonb_build_object(
        'code', p.staff_code, 'name', p.full_name, 'role', p.role, 'active', p.is_active,
        'two_step', exists (select 1 from auth.mfa_factors f where f.user_id = p.id and f.status = 'verified'),
        'last_login', a.last_login, 'wrong_day', a.wrong_day, 'wrong_month', a.wrong_month, 'paused', a.wrong_now >= 5)
        order by case p.role when 'owner' then 0 when 'manager' then 1 else 2 end, p.staff_code)
      from public.profiles p cross join lateral (
        select max(t.created_at) filter (where t.ok) last_login,
          count(*) filter (where not t.ok and t.created_at > now() - interval '15 minutes') wrong_now,
          count(*) filter (where not t.ok and t.created_at > now() - interval '1 day') wrong_day,
          count(*) filter (where not t.ok and t.created_at > now() - interval '30 days') wrong_month
        from public.staff_login_attempts t where t.staff_code = p.staff_code and t.kind = 'login') a
      where p.staff_code is not null), '[]'),
    'recent', coalesce((select jsonb_agg(jsonb_build_object('at', r.created_at, 'code', r.staff_code, 'kind', r.kind, 'ok', r.ok,
        'known_place', exists (select 1 from public.staff_login_attempts k where k.staff_code = r.staff_code and k.ip_hash = r.ip_hash and k.kind = 'login' and k.ok
          and k.created_at < r.created_at and k.created_at > r.created_at - interval '30 days')) order by r.created_at desc)
      from (select * from public.staff_login_attempts where created_at > now() - interval '30 days' order by created_at desc limit 60) r), '[]'));
end $$;
revoke all on function public.security_overview() from public, anon;
grant execute on function public.security_overview() to authenticated;

create function private.staff_login_alert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_title text := 'Wrong passwords for Staff ID ' || new.staff_code;
begin
  if exists (select 1 from public.profiles where staff_code = new.staff_code)
    and (select count(*) from public.staff_login_attempts where staff_code = new.staff_code and kind = 'login' and not ok and created_at > now() - interval '15 minutes') >= 5
    and not exists (select 1 from public.notifications where recipient_role = 'owner' and title = v_title and created_at > now() - interval '6 hours') then
    perform private.notify('owner', null, v_title, 'A wrong password was typed 5 times. The ID is paused for 15 minutes. If it was not the person, set a new password for them.', 'alert', '/app/owner/security');
  end if;
  return null;
exception when others then return null;  -- a message that cannot be saved must not stop the sign-in page
end $$;
revoke all on function private.staff_login_alert() from public;
create trigger staff_login_alert after insert on public.staff_login_attempts for each row when (new.kind = 'login' and not new.ok) execute function private.staff_login_alert();

-- ---------------------------------------------------------------- 5. website forms: limit per connection
update private.form_guard set ip_limit = 'on' where id;

-- ---------------------------------------------------------------- 6. clean-up (daily, 02:50 India time)
select cron.schedule('staff-login-cleanup', '20 21 * * *', $c$delete from public.staff_login_attempts where created_at < now() - interval '180 days'$c$);

-- ---------------------------------------------------------------- check before saving
do $$
declare v text;
begin
  select string_agg(c.relname, ', ') into v from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'p') and (not c.relrowsecurity
    or has_table_privilege('anon', c.oid, 'insert, update, delete, truncate') or has_table_privilege('authenticated', c.oid, 'truncate')
    or (has_table_privilege('anon', c.oid, 'select') and not exists (select 1 from pg_policy p where p.polrelid = c.oid and p.polcmd in ('r', '*') and (p.polroles = '{0}' or 'anon'::regrole = any (p.polroles)))));
  if v is not null then raise exception 'Rights are still too wide on: %', v; end if;
end $$;
commit;

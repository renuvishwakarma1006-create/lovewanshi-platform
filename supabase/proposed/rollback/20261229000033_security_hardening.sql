-- =====================================================================
-- ROLLBACK of 20261229000033_security_hardening.sql. Run only if that file was applied and must be undone.
--   * No row of customers, enquiries, sales, finance or RC is changed. The wider rights come back.
--   * The page "Security" then says that its figures are not available; everything else works as before.
-- =====================================================================
begin;
set local lock_timeout = '5s';

select cron.unschedule('staff-login-cleanup');
update private.form_guard set ip_limit = 'monitor' where id;

drop trigger staff_login_alert on public.staff_login_attempts;
drop function private.staff_login_alert();
drop function public.security_overview();
drop trigger rc_ledger_limit_reversal on public.rc_ledger;
drop function private.guard_rc_limit_reversal();
create policy "staff create finance applications" on public.finance_applications for insert to authenticated with check ((select private.is_staff()));

alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on sequences to anon;
do $$
declare t text;
begin
  for t in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and c.relname not in ('notifications', 'sales') loop
    execute format('grant all on public.%I to anon', t);
    execute format('grant truncate, trigger, references on public.%I to authenticated', t);
  end loop;
  if current_setting('server_version_num')::int >= 170000 then
    execute 'grant maintain on all tables in schema public to authenticated';
    execute 'revoke maintain on public.sales from authenticated';
    execute 'grant maintain on public.notifications to anon';
  end if;
end $$;
grant select, trigger, references on public.notifications to anon;
grant trigger, references on public.notifications to authenticated;
grant all on all sequences in schema public to anon;
revoke all on sequence public.sale_ref_seq from anon;
grant select, insert, update, delete on public.staff_login_attempts, public.service_track_attempts to authenticated;
grant insert on public.automation_deliveries, public.automation_events, public.automation_runs, public.automation_settings, public.call_logs, public.finance_applications,
  public.finance_audit_log, public.finance_enquiries, public.finance_enquiry_assignments, public.finance_enquiry_preferences, public.finance_enquiry_status_history,
  public.finance_partner_member_requests, public.finance_partner_members, public.finance_partner_verifications, public.finance_status_history, public.gold_leads,
  public.profiles, public.rc_access, public.rc_accounts, public.rc_ledger, public.reviews, public.service_bookings, public.service_feedback, public.service_quotations,
  public.settings, public.spare_part_enquiries, public.whatsapp_messages, public.whatsapp_settings to authenticated;
grant update on public.activity_logs, public.automation_deliveries, public.automation_events, public.automation_runs, public.call_logs, public.finance_audit_log,
  public.finance_enquiry_preferences, public.finance_enquiry_status_history, public.finance_notes, public.finance_partner_member_requests, public.finance_partner_members,
  public.finance_partner_verifications, public.finance_status_history, public.interactions, public.negotiation_notes, public.rc_access, public.rc_accounts, public.rc_ledger,
  public.saved_vehicles, public.service_booking_events, public.service_quotations, public.whatsapp_messages to authenticated;
grant delete on public.activity_logs, public.automation_deliveries, public.automation_events, public.automation_runs, public.automation_settings, public.call_logs,
  public.finance_applications, public.finance_audit_log, public.finance_documents, public.finance_enquiry_assignments, public.finance_enquiry_documents,
  public.finance_enquiry_preferences, public.finance_enquiry_status_history, public.finance_notes, public.finance_partner_member_requests, public.finance_partner_members,
  public.finance_partner_verifications, public.finance_status_history, public.gold_leads, public.interactions, public.negotiation_notes, public.profiles, public.rc_access,
  public.rc_accounts, public.rc_ledger, public.service_booking_events, public.service_quotations, public.settings, public.whatsapp_messages, public.whatsapp_settings to authenticated;
commit;

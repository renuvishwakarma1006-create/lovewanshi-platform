-- ROLLBACK of 20261231000044_close_unused_doors.sql: the rights are again as they were before.
begin;
set local lock_timeout = '5s';
drop policy "catalog media: owner and managers list" on storage.objects;
create policy "catalog media: public read" on storage.objects for select to anon, authenticated using (bucket_id = 'catalog-media');

alter default privileges in schema private revoke execute on functions from authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon;
alter default privileges grant execute on functions to public;

do $$
declare
  f text;
  -- open to everybody, without a right of their own
  v_all text[] := array[
    'actor_name()', 'after_profile_insert()', 'after_profile_update()', 'apply_account_status()',
    'au_customer(uuid)', 'au_employee(uuid)', 'au_manager(uuid)', 'au_mask(text)',
    'au_owner()', 'au_partner_members(uuid)', 'au_rc_managers(uuid)', 'automation_capture()',
    'automation_cleanup()', 'automation_enqueue(text,text,uuid,jsonb,text)', 'automation_kick()', 'automation_settings_touch()',
    'automation_wa_status()', 'automation_watchdog()', 'display_phone(text)', 'ensure_customer(text,text,text,text)',
    'finance_audit()', 'guard_finance_assignment()', 'guard_finance_document()', 'guard_finance_enquiry()',
    'guard_finance_partner()', 'guard_manager_code()', 'guard_profile_update()', 'guard_rc_account()',
    'guard_service_booking()', 'guard_staff_records()', 'guard_whatsapp_settings()', 'handle_new_user()',
    'log(text,text)', 'normalize_phone(text)', 'notify(public.app_role,uuid,text,text,public.notification_kind,text)', 'on_finance_status_change()',
    'on_service_booking_change()', 'queue_whatsapp()', 'rc_can_manage_limits(uuid)', 'rc_can_record(uuid)',
    'rc_can_verify(uuid)', 'rc_can_view(uuid)', 'rc_figures(uuid)', 'rc_inr(numeric)',
    'rc_is_reversed(uuid)', 'rc_ledger_immutable()', 'rc_notify(uuid,text,text,text,text)', 'sync_employee_account()',
    'sync_profile_from_auth()'];
  -- open to everybody, and named for visitors and signed-in people
  v_named text[] := array[
    'can_manage_booking(uuid)', 'can_see_customer(uuid)', 'can_see_employee(uuid)', 'can_see_finance(uuid)',
    'is_my_booking(uuid)', 'is_owner()', 'is_staff()', 'my_bank_id()',
    'my_customer_id()', 'my_employee_id()', 'my_manager_id()', 'my_profile_role()',
    'my_recipient_id()', 'random_ref(text)', 'service_actor()', 'touch_updated_at()'];
  -- open to everybody, and named for signed-in people
  v_signed text[] := array[
    'can_manage_finance_enquiry(uuid)', 'can_read_finance_document(text)', 'can_upload_finance_document(text)', 'can_view_finance_enquiry(uuid)',
    'is_owner_or_manager()', 'is_partner_admin(uuid)', 'my_partner_id()', 'partner_assigned(uuid)',
    'rc_side(uuid)'];
begin
  foreach f in array v_all loop
    if to_regprocedure('private.' || f) is null then continue; end if;
    execute format('grant execute on function private.%s to public', f); execute format('revoke execute on function private.%s from anon, authenticated, service_role', f);
  end loop;
  foreach f in array v_named loop
    if to_regprocedure('private.' || f) is null then continue; end if;
    execute format('grant execute on function private.%s to public, anon', f); execute format('revoke execute on function private.%s from service_role', f);
  end loop;
  foreach f in array v_signed loop
    if to_regprocedure('private.' || f) is null then continue; end if;
    execute format('grant execute on function private.%s to public', f); execute format('revoke execute on function private.%s from service_role', f);
  end loop;
  grant execute on function private.second_step_ok() to anon;
end $$;
commit;

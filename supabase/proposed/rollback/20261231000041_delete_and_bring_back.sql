-- =====================================================================
-- ROLLBACK of 20261231000041_delete_and_bring_back.sql. Run only if that file was applied and must be undone.
--   * It stops while deleted entries are kept: bring them back first (or decide that they may be lost).
-- =====================================================================
begin;
set local lock_timeout = '5s';
do $$ begin if exists (select 1 from public.deleted_items) then raise exception 'There are deleted entries. Bring them back first; nothing was changed.'; end if; end $$;
drop policy "delete own notifications" on public.notifications;
revoke delete on public.notifications from authenticated;
drop trigger automation_finance_applications on public.finance_applications;
create trigger automation_finance_applications after insert or update of status on public.finance_applications for each row execute function private.automation_capture();
drop trigger whatsapp_finance_new on public.finance_applications;
create trigger whatsapp_finance_new after insert on public.finance_applications for each row execute function private.queue_whatsapp('finance');
drop trigger automation_finance_enquiries on public.finance_enquiries;
create trigger automation_finance_enquiries after insert or update of status, employee_id on public.finance_enquiries for each row execute function private.automation_capture();
drop trigger automation_finance_assignments on public.finance_enquiry_assignments;
create trigger automation_finance_assignments after insert or update of active on public.finance_enquiry_assignments for each row execute function private.automation_capture();
drop trigger automation_finance_documents on public.finance_enquiry_documents;
create trigger automation_finance_documents after insert or update of status on public.finance_enquiry_documents for each row execute function private.automation_capture();
drop trigger automation_gold_leads on public.gold_leads;
create trigger automation_gold_leads after insert on public.gold_leads for each row execute function private.automation_capture();
drop trigger whatsapp_gold on public.gold_leads;
create trigger whatsapp_gold after insert on public.gold_leads for each row execute function private.queue_whatsapp('gold');
drop trigger service_bookings_after_insert on public.service_bookings;
create trigger service_bookings_after_insert after insert on public.service_bookings for each row execute function private.on_service_booking_change();
drop trigger whatsapp_service on public.service_bookings;
create trigger whatsapp_service after insert on public.service_bookings for each row execute function private.queue_whatsapp('service');
drop function public.delete_item(text, uuid, boolean), public.restore_item(uuid), public.deleted_items_list(text);
drop function private.put_back(regclass, jsonb, boolean), private.collect_rows(regclass, jsonb, jsonb, jsonb), private.may_delete(text, uuid);
drop table public.deleted_items;
notify pgrst, 'reload schema';
commit;

-- =====================================================================
-- ROLLBACK of 20261230000035_delete_enquiries.sql. Run only if that file was applied and must be undone.
--   * It stops while deleted enquiries are kept: bring them back first (or decide that they may be lost).
-- =====================================================================
begin;
set local lock_timeout = '5s';
do $$ begin if exists (select 1 from public.deleted_enquiries) then raise exception 'There are deleted enquiries. Bring them back first; nothing was changed.'; end if; end $$;
drop trigger automation_enquiries on public.enquiries;
create trigger automation_enquiries after insert or update of employee_id on public.enquiries for each row execute function private.automation_capture();
drop trigger whatsapp_enquiry on public.enquiries;
create trigger whatsapp_enquiry after insert on public.enquiries for each row execute function private.queue_whatsapp('enquiry');
drop function public.delete_enquiry(uuid, text), public.restore_enquiry(uuid);
drop table public.deleted_enquiries;
drop function private.can_restore_enquiry(uuid, uuid);
commit;

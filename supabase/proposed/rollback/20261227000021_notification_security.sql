-- =====================================================================
-- ROLLBACK of 20261227000021_notification_security.sql. Run only if that migration was applied and must be undone.
--   * No row is changed. Undoing it brings the earlier, wider rights back.
-- =====================================================================
begin;
set local lock_timeout = '5s';
alter policy "mark own notifications read" on public.notifications
  using (recipient_role = (select private.my_profile_role()) and (recipient_id is null or recipient_id = (select private.my_recipient_id())))
  with check (recipient_role = (select private.my_profile_role()) and (recipient_id is null or recipient_id = (select private.my_recipient_id())));
alter policy "owner and managers send messages" on public.notifications
  with check ((select private.my_profile_role()) = any (array['owner', 'manager']::public.app_role[]));
revoke update (read) on public.notifications from authenticated;
revoke insert (recipient_role, recipient_id, title, body, kind, link) on public.notifications from authenticated;
grant insert, update, delete, truncate on public.notifications to anon, authenticated;
alter table public.notifications drop constraint notifications_link_internal;

CREATE OR REPLACE FUNCTION private.notify(p_role app_role, p_recipient uuid, p_title text, p_body text, p_kind notification_kind, p_link text)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  insert into public.notifications (recipient_role, recipient_id, title, body, kind, link)
  values (p_role, p_recipient, p_title, p_body, p_kind, p_link)
$function$;

drop function private.dashboard_link_ok(text);

commit;

-- =====================================================================
-- APPLIED to the live database on 29 December 2026. Review: docs/DATABASE_MIGRATION_REVIEW.md
--
-- Notification security.
--
--   * Reading: unchanged.
--   * Marking as read: the only change anyone can make through the website's API. The text,
--     the recipient and the link of a notification can no longer be edited by anyone.
--   * Sending: the owner to any person; a manager to the owner or to an employee of the
--     manager's own team. Same screens as today.
--   * Links: only pages inside the dashboard (/app/...). Checked by the table itself, so it
--     also covers messages written by the automation.
--   * Existing rows: none is changed.
--
-- Rollback: supabase/proposed/rollback/20261227000021_notification_security.sql
-- =====================================================================
begin;
set local lock_timeout = '5s';

/** true for an empty link or a page inside the dashboard, e.g. /app/owner/enquiries or /app/owner/banks?tab=rc */
create function private.dashboard_link_ok(p_link text)
returns boolean language sql immutable set search_path = '' as $$
  select p_link is null or (char_length(p_link) <= 200
    and p_link ~ '^/app/(owner|manager|employee|bank|customer)(/[A-Za-z0-9_-]+)*(\?[A-Za-z0-9_-]+=[A-Za-z0-9_-]+(&[A-Za-z0-9_-]+=[A-Za-z0-9_-]+)*)?$')
$$;
revoke all on function private.dashboard_link_ok(text) from public;
grant execute on function private.dashboard_link_ok(text) to authenticated, service_role;

-- the same rule on the table (stops the migration if an existing row does not fit; nothing is changed then)
alter table public.notifications add constraint notifications_link_internal check (
  link is null or (char_length(link) <= 200
    and link ~ '^/app/(owner|manager|employee|bank|customer)(/[A-Za-z0-9_-]+)*(\?[A-Za-z0-9_-]+=[A-Za-z0-9_-]+(&[A-Za-z0-9_-]+=[A-Za-z0-9_-]+)*)?$'));

-- server code: a link that does not fit is left out, so the notification itself is never lost;
-- a customer notification always needs one named customer
create or replace function private.notify(p_role public.app_role, p_recipient uuid, p_title text, p_body text, p_kind public.notification_kind, p_link text)
returns void language sql security definer set search_path = '' as $$
  insert into public.notifications (recipient_role, recipient_id, title, body, kind, link)
  select p_role, p_recipient, p_title, p_body, p_kind, case when private.dashboard_link_ok(p_link) then p_link end
  where p_role <> 'customer' or p_recipient is not null
$$;

-- ---------------------------------------------------------------- column rights
revoke insert, update, delete, truncate on public.notifications from anon, authenticated;
grant update (read) on public.notifications to authenticated;
grant insert (recipient_role, recipient_id, title, body, kind, link) on public.notifications to authenticated;

-- ---------------------------------------------------------------- mark as read: own notifications only
alter policy "mark own notifications read" on public.notifications
  using (recipient_role = (select private.my_profile_role())
    and ((recipient_id is null and recipient_role <> 'customer') or recipient_id = (select private.my_recipient_id())))
  with check (read and recipient_role = (select private.my_profile_role())
    and ((recipient_id is null and recipient_role <> 'customer') or recipient_id = (select private.my_recipient_id())));

-- ---------------------------------------------------------------- sending
alter policy "owner and managers send messages" on public.notifications
  with check (
    ((select private.my_profile_role()) = 'owner' and (recipient_role <> 'customer' or recipient_id is not null)
      or (select private.my_profile_role()) = 'manager'
         and (recipient_role = 'owner' or (recipient_role = 'employee' and recipient_id is not null and (select private.can_see_employee(recipient_id)))))
    and not read
    and char_length(trim(title)) between 1 and 150 and char_length(body) <= 1000
    and private.dashboard_link_ok(link)
    and (link is null or link ~ ('^/app/' || recipient_role::text || '(/|\?|$)')));

commit;

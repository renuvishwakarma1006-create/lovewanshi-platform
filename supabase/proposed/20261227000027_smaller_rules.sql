-- =====================================================================
-- APPLIED to the live database on 29 December 2026. Review: docs/DATABASE_MIGRATION_REVIEW.md
--
-- Three smaller rules. Independent of the other proposed files.
--
--   * Activity log: the database itself fills in who acted, their role and the time.
--   * Booking photos: at most 6 in one booking folder, and a daily limit for photos that do not
--     belong to a booking yet.
--   * Finance partner staff: an account can be linked only after its email address is confirmed.
--   * Existing rows: none is changed.
--
-- Rollback: supabase/proposed/rollback/20261227000027_smaller_rules.sql
-- =====================================================================
begin;
set local lock_timeout = '5s';

-- ---------------------------------------------------------------- activity log
create function private.activity_log_stamp() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- entries written by the database's own functions are already correct
  if current_user in ('anon', 'authenticated') then
    new.actor := private.actor_name();
    new.actor_role := coalesce(private.my_profile_role()::text, 'system');
    new.created_at := now();
    new.action := left(new.action, 200);
    new.target := left(new.target, 400);
  end if;
  return new;
end $$;
revoke all on function private.activity_log_stamp() from public, anon, authenticated;
create trigger activity_log_stamp before insert on public.activity_logs for each row execute function private.activity_log_stamp();

-- ---------------------------------------------------------------- booking photos
/** Room for one more photo: up to 6 in a folder, and up to 100 a day that no booking uses yet. */
create function private.booking_photo_ok(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_name ~ '^uploads/[0-9a-f-]{36}/[A-Za-z0-9._-]{1,80}$'
     and (select count(*) from storage.objects o where o.bucket_id = 'booking-photos' and starts_with(o.name, left(p_name, 45))) < 6
     and (select count(*) from storage.objects o where o.bucket_id = 'booking-photos' and o.created_at > now() - interval '1 day'
            and not exists (select 1 from public.service_bookings b where o.name = any (b.photos))) < 100
$$;
revoke all on function private.booking_photo_ok(text) from public;
grant execute on function private.booking_photo_ok(text) to anon, authenticated;
alter policy "booking photos: upload" on storage.objects
  with check (bucket_id = 'booking-photos' and (storage.foldername(name))[1] = 'uploads' and array_length(storage.foldername(name), 1) = 2
              and private.booking_photo_ok(name));

-- ---------------------------------------------------------------- finance partner staff (one check added, the rest is unchanged)
create or replace function public.link_partner_member(p_partner uuid, p_email text, p_role text default 'partner_staff')
returns void language plpgsql security definer set search_path = '' as $$
declare pr public.profiles;
begin
  if not private.is_owner() then raise exception 'Only the owner links bank staff accounts' using errcode = '42501'; end if;
  if p_role not in ('partner_admin', 'partner_staff') then raise exception 'Unknown role' using errcode = '22023'; end if;
  if not exists (select 1 from public.finance_partners where id = p_partner) then raise exception 'Partner not found' using errcode = '22023'; end if;
  select * into pr from public.profiles where lower(email) = lower(trim(p_email));
  if not found then raise exception 'No account with that email. Ask them to sign up on the website first.' using errcode = '22023'; end if;
  if not exists (select 1 from auth.users u where u.id = pr.id and lower(u.email) = lower(trim(p_email)) and u.email_confirmed_at is not null) then
    raise exception 'That email address is not confirmed yet. Ask them to open the confirmation email first.' using errcode = '22023';
  end if;
  if pr.role in ('owner', 'manager', 'employee') then raise exception 'That account belongs to LOVEWANSHI staff' using errcode = '22023'; end if;
  if pr.role = 'bank' and pr.bank_id is not null and pr.bank_id <> p_partner and exists (select 1 from public.finance_partner_members m where m.profile_id = pr.id and m.active) then
    raise exception 'That account is already active for another partner' using errcode = '22023';
  end if;
  perform set_config('lw.system', 'on', true);
  update public.profiles set role = 'bank', bank_id = p_partner, customer_id = null where id = pr.id;
  perform set_config('lw.system', 'off', true);
  insert into public.finance_partner_members (partner_id, profile_id, member_role, active, added_by)
  values (p_partner, pr.id, p_role, true, private.actor_name())
  on conflict (profile_id) do update set partner_id = excluded.partner_id, member_role = excluded.member_role, active = true, added_by = excluded.added_by;
  update public.finance_partner_member_requests set status = 'approved', decided_by = private.actor_name(), decided_at = now()
  where partner_id = p_partner and lower(email) = lower(trim(p_email)) and status = 'pending';
end $$;

commit;

-- =====================================================================
-- ROLLBACK of 20261227000027_smaller_rules.sql. Run only if that migration was applied and must be undone.
--   * No row is changed. Undoing it brings the earlier, weaker rules back.
-- =====================================================================
begin;
set local lock_timeout = '5s';
drop trigger activity_log_stamp on public.activity_logs;
drop function private.activity_log_stamp();
alter policy "booking photos: upload" on storage.objects
  with check (bucket_id = 'booking-photos' and (storage.foldername(name))[1] = 'uploads' and array_length(storage.foldername(name), 1) = 2);
drop function private.booking_photo_ok(text);
create or replace function public.link_partner_member(p_partner uuid, p_email text, p_role text default 'partner_staff')
returns void language plpgsql security definer set search_path = '' as $$
declare pr public.profiles;
begin
  if not private.is_owner() then raise exception 'Only the owner links bank staff accounts' using errcode = '42501'; end if;
  if p_role not in ('partner_admin', 'partner_staff') then raise exception 'Unknown role' using errcode = '22023'; end if;
  if not exists (select 1 from public.finance_partners where id = p_partner) then raise exception 'Partner not found' using errcode = '22023'; end if;
  select * into pr from public.profiles where lower(email) = lower(trim(p_email));
  if not found then raise exception 'No account with that email. Ask them to sign up on the website first.' using errcode = '22023'; end if;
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

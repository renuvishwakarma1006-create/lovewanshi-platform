-- =====================================================================
-- Customer accounts: profile details, verified-contact tracking,
-- profile pictures, and keeping profiles in step with Supabase Auth.
-- Safe to re-run.
-- =====================================================================

-- 1. Extra profile fields --------------------------------------------
alter table public.profiles
  add column if not exists date_of_birth date,
  add column if not exists avatar_url text,
  add column if not exists phone_verified boolean not null default false,
  add column if not exists email_verified boolean not null default false,
  add column if not exists updated_at timestamptz not null default now();

do $$ begin
  alter table public.profiles add constraint profiles_dob_sane
    check (date_of_birth is null or (date_of_birth > date '1900-01-01' and date_of_birth <= current_date));
exception when duplicate_object then null; end $$;

-- 2. Phone formatting --------------------------------------------------
-- Indian numbers are stored as 10 digits (existing convention); others as +<digits>.
create or replace function private.display_phone(p text)
returns text language sql immutable set search_path = '' as $$
  select case
    when p is null or regexp_replace(p, '\D', '', 'g') = '' then null
    when regexp_replace(p, '\D', '', 'g') ~ '^91[6-9][0-9]{9}$' then right(regexp_replace(p, '\D', '', 'g'), 10)
    when regexp_replace(p, '\D', '', 'g') ~ '^[6-9][0-9]{9}$' then regexp_replace(p, '\D', '', 'g')
    else '+' || regexp_replace(p, '\D', '', 'g')
  end
$$;

-- 3. New auth user -> profile ------------------------------------------
-- A customer record is linked ONLY through a phone number that Supabase Auth
-- has verified by OTP. A phone typed into the sign-up form (metadata) is kept
-- as an unverified contact number and never used to link records.
create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_verified_phone text := case when new.phone is not null and new.phone <> '' and new.phone_confirmed_at is not null
                                then private.display_phone(new.phone) end;
  v_phone text := coalesce(v_verified_phone, private.display_phone(nullif(meta ->> 'phone', '')));
  v_name text := coalesce(nullif(trim(meta ->> 'full_name'), ''), nullif(trim(meta ->> 'name'), ''), 'New Customer');
  v_dob date;
  v_customer uuid;
begin
  begin v_dob := nullif(meta ->> 'date_of_birth', '')::date; exception when others then v_dob := null; end;
  if v_dob is not null and (v_dob <= date '1900-01-01' or v_dob > current_date) then v_dob := null; end if;
  if v_verified_phone ~ '^[6-9][0-9]{9}$' then
    select id into v_customer from public.customers where phone = v_verified_phone;
  end if;
  insert into public.profiles (id, role, full_name, phone, email, customer_id, date_of_birth, avatar_url, phone_verified, email_verified)
  values (new.id, 'customer', v_name, v_phone, new.email, v_customer, v_dob,
          nullif(coalesce(meta ->> 'avatar_url', meta ->> 'picture'), ''),
          v_verified_phone is not null, new.email_confirmed_at is not null)
  on conflict (id) do nothing;
  return new;
end $$;

-- 4. Auth user changed -> keep profile in step --------------------------
-- Runs when an email is confirmed / changed, or a phone is verified / changed.
create or replace function private.sync_profile_from_auth()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_verified_phone text := case when new.phone is not null and new.phone <> '' and new.phone_confirmed_at is not null
                                then private.display_phone(new.phone) end;
  v_customer uuid;
begin
  update public.profiles p set
    email = coalesce(new.email, p.email),
    email_verified = (new.email_confirmed_at is not null),
    phone = coalesce(v_verified_phone, p.phone),
    phone_verified = (v_verified_phone is not null),
    updated_at = now()
  where p.id = new.id;

  if v_verified_phone ~ '^[6-9][0-9]{9}$' then
    select id into v_customer from public.customers where phone = v_verified_phone;
    if v_customer is not null then
      update public.profiles set customer_id = v_customer
      where id = new.id and customer_id is null and role = 'customer';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists on_auth_user_updated on auth.users;
create trigger on_auth_user_updated
  after update of email, email_confirmed_at, phone, phone_confirmed_at on auth.users
  for each row execute function private.sync_profile_from_auth();

-- 5. Profile guard: contact details come only from verified auth data ----
create or replace function private.guard_profile_update()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- server-side contexts (SQL editor, service role, auth triggers) have no signed-in user
  if (select auth.uid()) is null then return new; end if;
  if not private.is_owner() and (
       new.role is distinct from old.role or new.manager_id is distinct from old.manager_id
    or new.employee_id is distinct from old.employee_id or new.bank_id is distinct from old.bank_id
    or new.customer_id is distinct from old.customer_id) then
    raise exception 'Only the owner can change roles or account links';
  end if;
  if not private.is_owner() and (
       new.email is distinct from old.email or new.email_verified is distinct from old.email_verified
    or new.phone_verified is distinct from old.phone_verified
    or (new.phone is distinct from old.phone and old.phone_verified)) then
    raise exception 'Verified email and phone can only be changed through account verification';
  end if;
  new.updated_at := now();
  return new;
end $$;

-- 6. Backfill flags for any existing accounts ---------------------------
update public.profiles p set
  email_verified = (u.email_confirmed_at is not null),
  phone_verified = (u.phone is not null and u.phone <> '' and u.phone_confirmed_at is not null)
from auth.users u where u.id = p.id;

-- 7. Profile pictures ----------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "avatars: owner uploads" on storage.objects;
create policy "avatars: owner uploads" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "avatars: owner updates" on storage.objects;
create policy "avatars: owner updates" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "avatars: owner deletes" on storage.objects;
create policy "avatars: owner deletes" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "avatars: owner reads" on storage.objects;
create policy "avatars: owner reads" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

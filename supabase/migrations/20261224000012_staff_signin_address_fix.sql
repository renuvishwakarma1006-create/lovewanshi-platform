-- The reserved-address check in handle_new_user (migration …0010) also blocked the
-- owner's staff-admin function, because Supabase Auth inserts the user before it
-- stores app_metadata. Staff sign-in addresses now carry a random part (set by the
-- staff-admin Edge Function), so they cannot be guessed or pre-registered, and an
-- address on that internal domain can never be verified by a member of the public.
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
  -- every new account is a customer; staff roles are set only by the owner's staff-admin function
  insert into public.profiles (id, role, full_name, phone, email, customer_id, date_of_birth, avatar_url, phone_verified, email_verified)
  values (new.id, 'customer', v_name, v_phone, new.email, v_customer, v_dob,
          nullif(coalesce(meta ->> 'avatar_url', meta ->> 'picture'), ''),
          v_verified_phone is not null, new.email_confirmed_at is not null)
  on conflict (id) do nothing;
  return new;
end $$;

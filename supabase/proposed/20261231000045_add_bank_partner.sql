-- File 45. The owner and the managers add a bank or finance company with its logo; Bajaj Finance is added.
--  * A new company is listed as "company we work with". It is never marked as an official partner: only the owner does that.
--  * A manager can also add or change the logo of a company. Everything else about it stays with the owner.
--  * Each change is written to the activity list, and the owner gets a message when a manager adds one.
-- No table and no access rule changes, and no existing company changes.
begin;
set local lock_timeout = '5s';

create function private.partner_logo_ok(p_logo text) returns boolean language sql immutable set search_path = '' as $$
  select p_logo is null or p_logo ~ '^https?://[^/\s]+/storage/v1/object/public/catalog-media/partner-logos/[A-Za-z0-9._-]+$'
$$;
revoke all on function private.partner_logo_ok(text) from public, anon, authenticated;

create function public.add_bank_partner(p_name text, p_type text, p_logo text default null, p_show boolean default true) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_name text := regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g'); v_slug text; v_id uuid;
begin
  if not private.is_owner_or_manager() then raise exception 'Only the owner or a manager can add a bank partner' using errcode = '42501'; end if;
  if char_length(v_name) not between 2 and 80 then raise exception 'Enter the name of the bank or finance company'; end if;
  if p_type is null or p_type not in ('private_bank', 'public_bank', 'small_finance_bank', 'nbfc', 'finance_company') then raise exception 'Choose the type of company'; end if;
  if not private.partner_logo_ok(p_logo) then raise exception 'Upload the logo again'; end if;
  perform pg_advisory_xact_lock(hashtext('add_bank_partner'));
  if exists (select 1 from public.finance_partners f where lower(v_name) in (lower(f.display_name), lower(f.legal_name))) then raise exception '% is already in the list', v_name; end if;
  v_slug := trim(both '-' from regexp_replace(lower(v_name), '[^a-z0-9]+', '-', 'g'));
  if v_slug = '' then v_slug := 'partner'; end if;
  if exists (select 1 from public.finance_partners f where f.slug = v_slug) then v_slug := v_slug || '-' || left(gen_random_uuid()::text, 6); end if;
  insert into public.finance_partners (display_name, legal_name, slug, company_type, logo_url, logo_authorized, public_visibility, sort)
  values (v_name, v_name, v_slug, p_type, p_logo, p_logo is not null, coalesce(p_show, true), (select coalesce(max(f.sort), 0) + 1 from public.finance_partners f)) returning id into v_id;
  perform private.log('added the bank partner', v_name);
  if not private.is_owner() then perform private.notify('owner', null, 'New bank partner · ' || v_name, 'Added by ' || private.actor_name(), 'alert', '/app/owner/banks/' || v_id); end if;
  return v_id;
end $$;

create function public.set_bank_partner_logo(p_id uuid, p_logo text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_name text;
begin
  if not private.is_owner_or_manager() then raise exception 'Only the owner or a manager can change a logo' using errcode = '42501'; end if;
  if p_logo is null or not private.partner_logo_ok(p_logo) then raise exception 'Upload the logo again'; end if;
  perform set_config('lw.system', 'on', true);
  update public.finance_partners set logo_url = p_logo, logo_authorized = true where id = p_id returning display_name into v_name;
  perform set_config('lw.system', '', true);
  if v_name is null then raise exception 'This company was not found'; end if;
  perform private.log('changed the logo of', v_name);
end $$;
revoke all on function public.add_bank_partner(text, text, text, boolean), public.set_bank_partner_logo(uuid, text) from public, anon;
grant execute on function public.add_bank_partner(text, text, text, boolean), public.set_bank_partner_logo(uuid, text) to authenticated;

insert into public.finance_partners (display_name, legal_name, short_name, slug, company_type, identity_confirmed, public_visibility, sort, internal_notes)
select 'Bajaj Finance', 'Bajaj Finance Limited', 'Bajaj', 'bajaj-finance', 'nbfc', true, true, (select coalesce(max(f.sort), 0) + 1 from public.finance_partners f), 'Added at the request of the owner. Not confirmed as an official partner; products and rates are not checked.'
where not exists (select 1 from public.finance_partners f where f.slug = 'bajaj-finance' or lower(f.display_name) = 'bajaj finance');
commit;

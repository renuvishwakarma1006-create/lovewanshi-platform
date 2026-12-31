-- File 46. The services and schemes of a bank partner, and a simple "Edit" for bank partners.
--  * New table finance_partner_services: service or scheme, name, details, one picture, last day, shown on the website or not. The owner and the managers
--    add, change and delete them. Visitors get them only through finance_directory(), for companies that are shown.
--  * The owner and the managers change the name, type, logo, website, support page, "about" text and visibility of a company. These
--    are shown to customers once somebody saved them this way (details_shown); until then nothing changes on the website. The web address, the "official
--    partner" status and the checks of the owner cannot be changed this way. The owner gets a message when a manager does it.
--  * No existing value and no existing access rule changes.
-- Rollback: supabase/proposed/rollback/20261231000046_bank_partner_services.sql
begin;
set local lock_timeout = '5s';

create table public.finance_partner_services (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.finance_partners(id) on delete cascade,
  kind text not null default 'service' check (kind in ('service', 'scheme')),
  name text not null check (char_length(trim(name)) between 2 and 100),
  details text check (char_length(details) <= 1500),
  photo_url text check (photo_url ~ '^https?://[^/\s"''<>]+/storage/v1/object/public/catalog-media/partner-services/[A-Za-z0-9._-]+$' and char_length(photo_url) <= 500),
  valid_until date,
  published boolean not null default true,
  created_at timestamptz not null default now()
);
create index finance_partner_services_partner_idx on public.finance_partner_services (partner_id, created_at);
alter table public.finance_partners add column details_shown boolean not null default false;
comment on column public.finance_partners.details_shown is 'The type, website, support page and about text were entered by the owner or a manager for the website.';
comment on table public.finance_partner_services is 'Services and schemes of the bank partners. Written by the owner and the managers.';
alter table public.finance_partner_services enable row level security;
revoke all on public.finance_partner_services from public, anon, authenticated;
grant select, insert, update, delete on public.finance_partner_services to authenticated;
create policy "partner services: owner and managers see" on public.finance_partner_services for select to authenticated using ((select private.is_owner_or_manager()));
create policy "partner services: owner and managers add" on public.finance_partner_services for insert to authenticated with check ((select private.is_owner_or_manager()));
create policy "partner services: owner and managers change" on public.finance_partner_services for update to authenticated using ((select private.is_owner_or_manager())) with check ((select private.is_owner_or_manager()));
create policy "partner services: owner and managers delete" on public.finance_partner_services for delete to authenticated using ((select private.is_owner_or_manager()));
create trigger finance_partner_services_audit after insert or update or delete on public.finance_partner_services for each row execute function private.finance_audit();

create function public.edit_bank_partner(p_id uuid, p_name text, p_type text, p_logo text default null, p_show boolean default true,
  p_about text default null, p_website text default null, p_support text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v_name text := regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g'); o public.finance_partners;
begin
  if not private.is_owner_or_manager() then raise exception 'Only the owner or a manager can edit a bank partner' using errcode = '42501'; end if;
  select * into o from public.finance_partners where id = p_id for update;
  if o.id is null then raise exception 'This company was not found'; end if;
  if char_length(v_name) not between 2 and 80 then raise exception 'Enter the name of the bank or finance company'; end if;
  if p_type is null or p_type not in ('private_bank', 'public_bank', 'small_finance_bank', 'nbfc', 'finance_company', o.company_type) then raise exception 'Choose the type of company'; end if;
  if not private.partner_logo_ok(p_logo) then raise exception 'Upload the logo again'; end if;
  if char_length(p_about) > 1500 then raise exception 'The text is too long'; end if;
  if p_website !~ '^https://\S+$' or p_support !~ '^https://\S+$' then raise exception 'Web addresses must start with https://'; end if;
  if exists (select 1 from public.finance_partners f where f.id <> p_id and lower(v_name) in (lower(f.display_name), lower(f.legal_name))) then raise exception '% is already in the list', v_name; end if;
  perform set_config('lw.system', 'on', true);
  update public.finance_partners set display_name = v_name, legal_name = case when legal_name = display_name then v_name else legal_name end, company_type = p_type,
    logo_url = coalesce(p_logo, logo_url), logo_authorized = p_logo is not null or logo_authorized, public_visibility = coalesce(p_show, public_visibility),
    description = nullif(trim(p_about), ''), official_website = nullif(trim(p_website), ''), customer_support_url = nullif(trim(p_support), ''), details_shown = true where id = p_id;
  perform set_config('lw.system', '', true);
  perform private.log('changed the bank partner', v_name);
  if not private.is_owner() then perform private.notify('owner', null, 'Bank partner changed · ' || v_name, 'Changed by ' || private.actor_name(), 'alert', '/app/owner/banks/' || p_id); end if;
end $$;
revoke all on function public.edit_bank_partner(uuid, text, text, text, boolean, text, text, text) from public, anon;
grant execute on function public.edit_bank_partner(uuid, text, text, text, boolean, text, text, text) to authenticated;

-- the public list, with the services added at the end
CREATE OR REPLACE FUNCTION public.finance_directory(p_slug text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(jsonb_agg(x order by (x->>'sort')::int, x->>'display_name'), '[]'::jsonb) from (
    select jsonb_build_object(
      'id', f.id, 'slug', f.slug, 'display_name', f.display_name, 'sort', f.sort,
      'legal_name', case when f.identity_confirmed then f.legal_name end,
      'company_type', case when f.identity_confirmed or f.details_shown then f.company_type else 'unverified' end,
      'logo_url', case when f.logo_authorized then f.logo_url end,
      'official_website', case when f.identity_confirmed or f.details_shown then f.official_website end,
      'official_contact_url', case when f.identity_confirmed then f.official_contact_url end,
      'customer_support_url', case when f.identity_confirmed or f.details_shown then f.customer_support_url end,
      'info_verified', f.verification_status in ('official_verified', 'partnership_confirmed', 'published'),
      'official_partner', f.partnership_status = 'confirmed' and f.verification_status in ('partnership_confirmed', 'published'),
      'description', case when f.details_shown or f.verification_status in ('official_verified', 'partnership_confirmed', 'published') then f.description end,
      'eligibility', case when f.verification_status in ('official_verified', 'partnership_confirmed', 'published') then jsonb_strip_nulls(jsonb_build_object(
          'customer_categories', f.eligibility_customer_categories, 'business', f.eligibility_business, 'age', f.eligibility_age,
          'credit', f.eligibility_credit, 'locations', f.eligibility_locations)) end,
      'last_verified_at', f.last_verified_at,
      'categories', coalesce((select jsonb_agg(c.vehicle_category order by c.vehicle_category) from public.finance_partner_vehicle_categories c
                              where c.partner_id = f.id and c.owner_confirmed and c.enabled), '[]'::jsonb),
      'products', coalesce((select jsonb_agg(jsonb_build_object(
          'id', pr.id, 'product_name', pr.product_name, 'vehicle_category', pr.vehicle_category, 'new_or_used', pr.new_or_used, 'product_description', pr.product_description,
          'eligibility', pr.eligibility, 'interest_rate_min', pr.interest_rate_min, 'interest_rate_max', pr.interest_rate_max, 'interest_rate_type', pr.interest_rate_type,
          'loan_amount_min', pr.loan_amount_min, 'loan_amount_max', pr.loan_amount_max, 'max_funding_pct', pr.max_funding_pct, 'min_tenure_months', pr.min_tenure_months,
          'maximum_tenure_months', pr.maximum_tenure_months, 'processing_fee_pct', pr.processing_fee_pct, 'processing_fee_amount', pr.processing_fee_amount,
          'documentation_charges', pr.documentation_charges, 'foreclosure_terms', pr.foreclosure_terms, 'other_charges', pr.other_charges,
          'official_product_url', pr.official_product_url, 'available_through_lovewanshi', pr.lovewanshi_status = 'confirmed', 'last_verified_at', pr.last_verified_at)
          order by pr.sort, pr.product_name)
        from public.finance_partner_products pr where pr.partner_id = f.id and pr.official_status = 'verified' and pr.public_visible), '[]'::jsonb),
      'documents', coalesce((select jsonb_agg(jsonb_build_object('document_name', d.document_name, 'notes', d.notes) order by d.sort, d.document_name)
        from public.finance_partner_documents d where d.partner_id = f.id and d.official_verified), '[]'::jsonb),
      'services', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'kind', v.kind, 'valid_until', v.valid_until, 'name', v.name, 'details', v.details, 'photo_url', v.photo_url) order by v.created_at, v.name)
        from public.finance_partner_services v where v.partner_id = f.id and v.published and (v.valid_until is null or v.valid_until >= (now() at time zone 'Asia/Kolkata')::date)), '[]'::jsonb)
    ) x
    from public.finance_partners f
    where f.public_visibility and (p_slug is null or f.slug = p_slug)
  ) s
$function$;
commit;

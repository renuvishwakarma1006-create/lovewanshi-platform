-- ROLLBACK of 20261231000046_bank_partner_services.sql. The services entered since then are deleted with the table: copy them first.
begin;
set local lock_timeout = '5s';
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
      'company_type', case when f.identity_confirmed then f.company_type else 'unverified' end,
      'logo_url', case when f.logo_authorized then f.logo_url end,
      'official_website', case when f.identity_confirmed then f.official_website end,
      'official_contact_url', case when f.identity_confirmed then f.official_contact_url end,
      'customer_support_url', case when f.identity_confirmed then f.customer_support_url end,
      'info_verified', f.verification_status in ('official_verified', 'partnership_confirmed', 'published'),
      'official_partner', f.partnership_status = 'confirmed' and f.verification_status in ('partnership_confirmed', 'published'),
      'description', case when f.verification_status in ('official_verified', 'partnership_confirmed', 'published') then f.description end,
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
        from public.finance_partner_documents d where d.partner_id = f.id and d.official_verified), '[]'::jsonb)
    ) x
    from public.finance_partners f
    where f.public_visibility and (p_slug is null or f.slug = p_slug)
  ) s
$function$;
drop function public.edit_bank_partner(uuid, text, text, text, boolean, text, text, text);
alter table public.finance_partners drop column details_shown;
drop table public.finance_partner_services;
commit;

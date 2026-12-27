-- =====================================================================
-- ROLLBACK of 20261227000026_gold_loan_consent_required.sql. Run only if that migration was applied and must be undone.
--   * Brings the older function back. No row is changed.
-- =====================================================================
begin;
set local lock_timeout = '5s';
CREATE OR REPLACE FUNCTION public.submit_gold_lead(p_name text, p_phone text, p_gold_grams numeric, p_loan_amount integer, p_bank_id uuid, p_location text DEFAULT NULL::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_cust public.customers; v_ref text; v_repeat text;
begin
  if coalesce(p_gold_grams, 0) <= 0 or coalesce(p_loan_amount, 0) <= 0 then raise exception 'Enter gold quantity and loan amount' using errcode = '22023'; end if;
  if p_bank_id is not null and not exists (select 1 from public.finance_partners where id = p_bank_id and public_visibility) then
    raise exception 'Choose a listed partner, or let us recommend one' using errcode = '22023';
  end if;
  v_repeat := private.form_gate('gold_loan', p_phone, null, jsonb_build_array(p_name, private.normalize_phone(p_phone), p_gold_grams, p_loan_amount, p_bank_id, p_location));
  if v_repeat is not null then return v_repeat; end if;
  v_cust := private.ensure_customer(p_name, p_phone, p_location, 'gold');
  insert into public.gold_leads (customer_id, employee_id, bank_id, gold_grams, loan_amount, location)
  values (v_cust.id, v_cust.employee_id, p_bank_id, p_gold_grams, p_loan_amount, coalesce(nullif(p_location, ''), v_cust.location))
  returning ref into v_ref;
  perform private.notify('owner', null, 'New gold loan lead', v_ref || ' · ' || v_cust.name || ' · ' || p_gold_grams || ' g', 'finance', '/app/owner/gold');
  perform private.log('submitted gold loan enquiry', v_ref || ' (' || v_cust.name || ')');
  perform private.form_done(v_ref);
  return v_ref;
end $function$;

revoke all on function public.submit_gold_lead(text, text, numeric, integer, uuid, text) from public;
grant execute on function public.submit_gold_lead(text, text, numeric, integer, uuid, text) to anon, authenticated, service_role;

commit;

-- =====================================================================
-- APPLIED to the live database on 29 December 2026. Review: docs/DATABASE_MIGRATION_REVIEW.md
-- Step 1 of 2. Apply after 20261227000022_public_form_protection.sql.
--
-- Stores the contact consent of a gold-loan enquiry: consent, the sentence shown, the server
-- time and the version of the privacy policy.
--
--   * Existing rows keep consent = NULL ("recorded before consent was stored"). No back-fill.
--   * RLS policies are not changed.
--   * The function the live website uses today stays until step 2, so nothing breaks in between.
--   * Consent details cannot be edited afterwards.
--
-- Rollback: supabase/proposed/rollback/20261227000025_gold_loan_consent.sql
-- =====================================================================
begin;
set local lock_timeout = '5s';
do $$ begin
  if to_regprocedure('private.form_gate(text,text,text,jsonb)') is null then raise exception 'Apply 20261227000022_public_form_protection.sql first'; end if;
end $$;

alter table public.gold_leads
  add column if not exists consent boolean,
  add column if not exists consent_text text,
  add column if not exists consent_at timestamptz,
  add column if not exists privacy_version text,
  drop constraint if exists gold_leads_consent_complete;
alter table public.gold_leads
  add constraint gold_leads_consent_complete check (
    case when consent is null then consent_text is null and consent_at is null and privacy_version is null
         else consent and consent_text is not null and consent_at is not null and privacy_version is not null end);
comment on column public.gold_leads.consent is 'true = the customer ticked the contact-consent box; NULL = enquiry recorded before consent was stored';

create or replace function private.guard_gold_consent() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (new.consent, new.consent_text, new.consent_at, new.privacy_version) is distinct from (old.consent, old.consent_text, old.consent_at, old.privacy_version) then
    raise exception 'Consent details cannot be changed' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function private.guard_gold_consent() from public, anon, authenticated;
drop trigger if exists gold_leads_consent_guard on public.gold_leads;
create trigger gold_leads_consent_guard before update on public.gold_leads for each row execute function private.guard_gold_consent();

create function public.submit_gold_lead(p_name text, p_phone text, p_gold_grams numeric, p_loan_amount integer, p_bank_id uuid, p_location text, p_consent boolean, p_consent_text text, p_privacy_version text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_cust public.customers; v_ref text; v_repeat text;
begin
  if p_consent is distinct from true then
    raise exception 'Please agree so we can contact you about this enquiry' using errcode = '22023';
  end if;
  if coalesce(char_length(trim(p_consent_text)), 0) not between 20 and 1000 then
    raise exception 'Please reload the page and try again' using errcode = '22023';
  end if;
  -- published versions of the privacy policy (the date shown on the privacy page)
  if p_privacy_version is null or p_privacy_version not in ('2026-12-27', '2026-12-29') then
    raise exception 'Please reload the page and try again' using errcode = '22023';
  end if;
  if not coalesce(p_gold_grams > 0 and p_gold_grams <= 10000 and p_loan_amount > 0 and p_loan_amount <= 1000000000, false) then
    raise exception 'Enter gold quantity and loan amount' using errcode = '22023';
  end if;
  if p_bank_id is not null and not exists (select 1 from public.finance_partners where id = p_bank_id and public_visibility) then
    raise exception 'Choose a listed partner, or let us recommend one' using errcode = '22023';
  end if;
  v_repeat := private.form_gate('gold_loan', p_phone, null, jsonb_build_array(p_name, private.normalize_phone(p_phone), p_gold_grams, p_loan_amount, p_bank_id, p_location));
  if v_repeat is not null then return v_repeat; end if;
  v_cust := private.ensure_customer(p_name, p_phone, p_location, 'gold');
  insert into public.gold_leads (customer_id, employee_id, bank_id, gold_grams, loan_amount, location, consent, consent_text, consent_at, privacy_version)
  values (v_cust.id, v_cust.employee_id, p_bank_id, p_gold_grams, p_loan_amount, coalesce(nullif(p_location, ''), v_cust.location),
    true, trim(p_consent_text), now(), p_privacy_version)
  returning ref into v_ref;
  perform private.notify('owner', null, 'New gold loan lead', v_ref || ' · ' || v_cust.name || ' · ' || p_gold_grams || ' g', 'finance', '/app/owner/gold');
  perform private.log('submitted gold loan enquiry', v_ref || ' (' || v_cust.name || ')');
  perform private.form_done(v_ref);
  return v_ref;
end $function$;

revoke all on function public.submit_gold_lead(text, text, numeric, integer, uuid, text, boolean, text, text) from public;
grant execute on function public.submit_gold_lead(text, text, numeric, integer, uuid, text, boolean, text, text) to anon, authenticated;

commit;

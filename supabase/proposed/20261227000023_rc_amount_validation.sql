-- =====================================================================
-- APPLIED to the live database on 29 December 2026. Review: docs/DATABASE_MIGRATION_REVIEW.md
--
-- RC amounts: strict validation in the database.
--
--   * An amount must be a real number, not negative, with at most 2 decimals and at most
--     ₹99,99,99,99,999.99. Dates must be real calendar dates in a sensible range.
--   * Checked twice: in the three write functions (clear message, nothing is saved) and by the
--     tables themselves (nothing can store such a value, whatever writes it).
--   * The calculations are unchanged: utilisation, availability, settlement, restoration,
--     reversal and renewal give the same amounts as before.
--   * A renewal now remembers the validity date it replaces, and reversing that renewal brings
--     the date back together with the amount.
--   * Existing rows: none is changed. If an existing row did not fit, the migration would stop.
--
-- Rollback: supabase/proposed/rollback/20261227000023_rc_amount_validation.sql
-- =====================================================================
begin;
set local lock_timeout = '5s';

/** true for a real amount from 0 to 99999999999.99 with at most 2 decimals */
create function private.rc_amount_ok(p numeric) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(p between 0 and 99999999999.99 and p = round(p, 2), false)
$$;
/** true for an empty date or a real date from 2000 to 2100 */
create function private.rc_date_ok(p date) returns boolean
language sql immutable set search_path = '' as $$
  select p is null or p between date '2000-01-01' and date '2100-12-31'
$$;
revoke all on function private.rc_amount_ok(numeric), private.rc_date_ok(date) from public, anon, authenticated;

-- the validity date a renewal replaced; 'infinity' means the account had no end date; empty for older entries
alter table public.rc_ledger add column valid_to_before date;

-- the tables refuse what the functions should never send
alter table public.rc_ledger
  add constraint rc_ledger_amounts_real check (
    amount between 0 and 99999999999.99
    and (limit_before is null or limit_before between 0 and 99999999999.99)
    and (limit_after is null or limit_after between 0 and 99999999999.99)),
  add constraint rc_ledger_dates_real check (
    txn_date between date '2000-01-01' and date '2100-12-31'
    and (valid_to_after is null or valid_to_after between date '2000-01-01' and date '2100-12-31'));
alter table public.rc_accounts
  add constraint rc_accounts_limit_real check (sanctioned_limit between 0 and 99999999999.99),
  add constraint rc_accounts_dates_real check (
    (valid_from is null or valid_from between date '2000-01-01' and date '2100-12-31')
    and (valid_to is null or valid_to between date '2000-01-01' and date '2100-12-31'));

-- the write functions: only the marked checks are new
CREATE OR REPLACE FUNCTION public.rc_create_account(p_partner uuid, p_name text, p_limit numeric, p_txn_date date, p_last4 text DEFAULT NULL::text, p_branch text DEFAULT NULL::text, p_category text DEFAULT NULL::text, p_valid_from date DEFAULT NULL::date, p_valid_to date DEFAULT NULL::date, p_low_pct numeric DEFAULT 10, p_reference text DEFAULT NULL::text, p_remarks text DEFAULT NULL::text, p_document text DEFAULT NULL::text, p_client_key uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_acc uuid; v_existing uuid;
begin
  if p_client_key is not null then
    select l.account_id into v_existing from public.rc_ledger l where l.client_key = p_client_key;
    if v_existing is not null then return v_existing; end if;
  end if;
  if not private.rc_can_manage_limits(p_partner) then raise exception 'You are not authorised to add RC accounts for this finance partner' using errcode = '42501'; end if;
  if not exists (select 1 from public.finance_partners where id = p_partner) then raise exception 'Unknown finance partner'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'Enter the RC account name'; end if;
  if not private.rc_amount_ok(p_limit) then raise exception 'Enter a valid sanctioned limit (up to 2 decimals)'; end if;
  if p_low_pct is not null and not (p_low_pct between 0 and 100) then raise exception 'The alert level must be between 0 and 100 percent'; end if;
  if not (private.rc_date_ok(p_valid_from) and private.rc_date_ok(p_valid_to)) then raise exception 'Enter valid dates'; end if;
  if p_txn_date is null or not private.rc_date_ok(p_txn_date) or p_txn_date > (now() at time zone 'Asia/Kolkata')::date then raise exception 'Enter the sanction date (not in the future)'; end if;
  if p_last4 is not null and p_last4 !~ '^[0-9]{4}$' then raise exception 'Account number: enter only the last 4 digits'; end if;
  if nullif(p_document, '') is not null and p_document not like p_partner::text || '/%' then raise exception 'The supporting document belongs to another finance partner'; end if;
  perform set_config('lw.rc', 'on', true);
  insert into public.rc_accounts (partner_id, account_name, account_number_last4, branch, product_category, valid_from, valid_to, low_limit_pct, status, created_by, sanctioned_limit)
  values (p_partner, trim(p_name), nullif(p_last4, ''), nullif(trim(coalesce(p_branch, '')), ''), nullif(trim(coalesce(p_category, '')), ''),
          p_valid_from, p_valid_to, coalesce(p_low_pct, 10), 'active', private.actor_name(), p_limit)
  returning id into v_acc;
  insert into public.rc_ledger (account_id, partner_id, kind, amount, txn_date, reference, remarks, document_path, limit_before, limit_after, client_key, created_by, created_by_name)
  values (v_acc, p_partner, 'initial_limit', p_limit, p_txn_date, nullif(trim(coalesce(p_reference, '')), ''), nullif(trim(coalesce(p_remarks, '')), ''),
          nullif(p_document, ''), 0, p_limit, p_client_key, (select auth.uid()), private.actor_name());
  perform set_config('lw.rc', 'off', true);
  perform private.rc_notify(p_partner, 'all', 'RC account added', trim(p_name) || ' · sanctioned ' || private.rc_inr(p_limit));
  return v_acc;
end $function$;

CREATE OR REPLACE FUNCTION public.rc_record(p_account uuid, p_kind text, p_amount numeric, p_txn_date date, p_reference text DEFAULT NULL::text, p_customer_ref text DEFAULT NULL::text, p_vehicle_ref text DEFAULT NULL::text, p_remarks text DEFAULT NULL::text, p_document text DEFAULT NULL::text, p_parent uuid DEFAULT NULL::uuid, p_valid_to date DEFAULT NULL::date, p_exception_reason text DEFAULT NULL::text, p_client_key uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  acc public.rc_accounts%rowtype;
  par public.rc_ledger%rowtype;
  f record;
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_amount numeric := p_amount;
  v_before numeric; v_after numeric;
  v_new_outstanding numeric; v_new_available numeric; v_new_sanctioned numeric;
  v_id uuid; v_existing uuid;
  v_remarks text := nullif(trim(coalesce(p_remarks, '')), '');
  v_reason text := nullif(trim(coalesce(p_exception_reason, '')), '');
  v_ref text := nullif(trim(coalesce(p_reference, '')), '');
  v_verified boolean := false;
  v_restore_date boolean := false;
  v_label text; v_aud text := 'all';
begin
  if p_client_key is not null then
    select id into v_existing from public.rc_ledger where client_key = p_client_key;
    if v_existing is not null then return v_existing; end if;
  end if;

  -- one writer at a time per account
  select * into acc from public.rc_accounts where id = p_account for update;
  if not found or not private.rc_can_view(acc.partner_id) then raise exception 'RC account not found' using errcode = '42501'; end if;
  if p_kind not in ('utilization', 'pending_recovery', 'confirmed_recovery', 'limit_enhancement', 'limit_reduction', 'limit_renewal', 'reversal') then
    raise exception 'Unknown transaction type';
  end if;

  -- permissions (checked here, never trusted from the screen)
  if p_kind in ('utilization', 'pending_recovery') and not private.rc_can_record(acc.partner_id) then
    raise exception 'You are not authorised to record RC transactions for this finance partner' using errcode = '42501';
  end if;
  if p_kind in ('confirmed_recovery', 'reversal') and not private.rc_can_verify(acc.partner_id) then
    raise exception 'Only the owner or a manager authorised to verify can do this' using errcode = '42501';
  end if;
  if p_kind in ('limit_enhancement', 'limit_reduction', 'limit_renewal') and not private.rc_can_manage_limits(acc.partner_id) then
    raise exception 'Only the owner or a manager authorised to manage limits can change the sanctioned limit' using errcode = '42501';
  end if;
  if v_reason is not null and not private.is_owner() then raise exception 'Only the owner can approve an exception' using errcode = '42501'; end if;

  -- basic checks
  -- an amount that is not a real number is refused for every kind of entry, also where it would not be used
  if p_amount is not null and not private.rc_amount_ok(p_amount) then raise exception 'Enter a valid amount (up to 2 decimals)'; end if;
  if not private.rc_date_ok(p_valid_to) then raise exception 'Enter a valid date'; end if;
  if p_txn_date is null or not private.rc_date_ok(p_txn_date) or p_txn_date > v_today then raise exception 'Enter the transaction date (not in the future)'; end if;
  if p_kind <> 'reversal' and p_kind <> 'confirmed_recovery' then
    if not private.rc_amount_ok(v_amount) then raise exception 'Enter a valid amount (up to 2 decimals)'; end if;
    if v_amount = 0 and p_kind <> 'limit_renewal' then raise exception 'The amount must be more than zero'; end if;
  end if;
  if p_kind in ('limit_enhancement', 'limit_reduction', 'limit_renewal', 'reversal') and v_remarks is null then
    raise exception 'Enter the reason for this change';
  end if;
  if nullif(p_document, '') is not null and p_document not like acc.partner_id::text || '/' || p_account::text || '/%' then
    raise exception 'The supporting document belongs to another RC account';
  end if;
  if acc.status = 'closed' then raise exception 'This RC account is closed'; end if;
  if acc.status = 'suspended' and p_kind = 'utilization' and v_reason is null then raise exception 'This RC account is suspended. New utilisation needs an owner exception.'; end if;

  select * into f from private.rc_figures(p_account);
  v_before := acc.sanctioned_limit;
  v_after := acc.sanctioned_limit;
  v_new_outstanding := f.outstanding;
  v_new_sanctioned := acc.sanctioned_limit;

  if p_kind = 'utilization' then
    if acc.valid_to is not null and acc.valid_to < p_txn_date and v_reason is null then raise exception 'This RC limit expired on %. Renew it first, or the owner can approve an exception.', to_char(acc.valid_to, 'DD Mon YYYY'); end if;
    v_new_outstanding := f.outstanding + v_amount;
    v_label := 'New utilisation';

  elsif p_kind = 'pending_recovery' then
    if v_amount > f.outstanding - f.pending_recovery then
      raise exception 'Recovery cannot be more than the outstanding amount not already pending (%)', private.rc_inr(greatest(f.outstanding - f.pending_recovery, 0));
    end if;
    v_label := 'Recovery received — awaiting verification'; v_aud := 'verifiers';

  elsif p_kind = 'confirmed_recovery' then
    if p_parent is not null then
      select * into par from public.rc_ledger where id = p_parent and account_id = p_account for update;
      if not found or par.kind <> 'pending_recovery' then raise exception 'Choose a pending recovery of this account to confirm'; end if;
      if private.rc_is_reversed(par.id) then raise exception 'That recovery was rejected'; end if;
      if exists (select 1 from public.rc_ledger where parent_id = par.id and kind = 'confirmed_recovery') then raise exception 'That recovery is already confirmed'; end if;
      if par.created_by = (select auth.uid()) and not private.is_owner() then raise exception 'Another authorised person must verify a recovery you recorded'; end if;
      v_amount := par.amount;
      if v_ref is null then v_ref := par.reference; end if;
    else
      if not private.rc_amount_ok(v_amount) or v_amount = 0 then raise exception 'Enter a valid amount (up to 2 decimals)'; end if;
      if v_amount > f.outstanding - f.pending_recovery then
        raise exception 'Recovery cannot be more than the outstanding amount not already pending (%)', private.rc_inr(greatest(f.outstanding - f.pending_recovery, 0));
      end if;
    end if;
    v_new_outstanding := f.outstanding - v_amount;
    v_verified := true;
    v_label := 'Recovery confirmed';

  elsif p_kind = 'limit_enhancement' then
    v_after := v_before + v_amount; v_new_sanctioned := v_after; v_label := 'Limit enhanced';
  elsif p_kind = 'limit_reduction' then
    if v_amount > v_before then raise exception 'The reduction is larger than the sanctioned limit (%)', private.rc_inr(v_before); end if;
    v_after := v_before - v_amount; v_new_sanctioned := v_after; v_label := 'Limit reduced';
  elsif p_kind = 'limit_renewal' then
    if p_valid_to is null or p_valid_to <= v_today then raise exception 'Enter the new validity date (after today)'; end if;
    v_after := v_amount; v_new_sanctioned := v_after; v_label := 'Limit renewed';

  elsif p_kind = 'reversal' then
    if p_parent is null then raise exception 'Choose the entry to reverse'; end if;
    select * into par from public.rc_ledger where id = p_parent and account_id = p_account for update;
    if not found then raise exception 'Entry not found in this account'; end if;
    if par.kind = 'reversal' then raise exception 'A reversal cannot itself be reversed. Record a new entry instead.'; end if;
    if private.rc_is_reversed(par.id) then raise exception 'That entry is already reversed'; end if;
    v_amount := par.amount;
    if par.kind = 'utilization' then
      v_new_outstanding := f.outstanding - par.amount;
      if v_new_outstanding < 0 then raise exception 'Recoveries already exceed what would remain after this reversal. Reverse the related recovery first.'; end if;
      if v_new_outstanding < f.pending_recovery then raise exception 'Reverse or confirm the pending recoveries first — the outstanding amount would fall below them'; end if;
    elsif par.kind = 'pending_recovery' then
      if exists (select 1 from public.rc_ledger where parent_id = par.id and kind = 'confirmed_recovery') then raise exception 'This recovery is already confirmed. Reverse the confirmation instead.'; end if;
    elsif par.kind = 'confirmed_recovery' then
      v_new_outstanding := f.outstanding + par.amount;
    else
      -- limit entries: only the latest limit change can be reversed; the limit goes back to its earlier value
      if exists (select 1 from public.rc_ledger l where l.account_id = p_account and l.kind in ('initial_limit', 'limit_enhancement', 'limit_reduction', 'limit_renewal')
                 and l.seq > par.seq and not private.rc_is_reversed(l.id)) then
        raise exception 'Only the most recent limit change can be reversed';
      end if;
      v_before := acc.sanctioned_limit; v_after := par.limit_before; v_new_sanctioned := v_after;
      v_restore_date := par.kind = 'limit_renewal' and par.valid_to_before is not null;
    end if;
    v_label := 'Correction / reversal of ' || par.txn_no;
  end if;

  if not private.rc_amount_ok(v_new_sanctioned) then raise exception 'The sanctioned limit would be too large'; end if;
  -- never leave the outstanding below zero, never let the available limit go below zero without an owner exception
  if v_new_outstanding < 0 then raise exception 'This would make the outstanding amount negative'; end if;
  v_new_available := v_new_sanctioned - v_new_outstanding;
  if v_new_available < 0 and v_reason is null then
    raise exception 'Not enough RC limit: % available now; this would go over the limit by %. The owner can approve an exception with a reason.',
      private.rc_inr(greatest(f.available, 0)), private.rc_inr(-v_new_available);
  end if;

  perform set_config('lw.rc', 'on', true);
  begin  -- the limit update and the ledger entry succeed or fail together
  if v_new_sanctioned is distinct from acc.sanctioned_limit then
    update public.rc_accounts set sanctioned_limit = v_new_sanctioned,
      valid_to = case when p_kind = 'limit_renewal' then p_valid_to else valid_to end,
      expiry_alert_stage = case when p_kind = 'limit_renewal' then null else expiry_alert_stage end
    where id = p_account;
  elsif p_kind = 'limit_renewal' then
    update public.rc_accounts set valid_to = p_valid_to, expiry_alert_stage = null where id = p_account;
  end if;
  if v_restore_date then
    update public.rc_accounts set valid_to = nullif(par.valid_to_before, 'infinity'), expiry_alert_stage = null where id = p_account;
  end if;
  insert into public.rc_ledger (account_id, partner_id, kind, amount, txn_date, reference, customer_ref, vehicle_ref, remarks, document_path, parent_id,
    limit_before, limit_after, valid_to_after, valid_to_before, exception_reason, client_key, created_by, created_by_name, verified_by, verified_by_name, verified_at)
  values (p_account, acc.partner_id, p_kind, v_amount, p_txn_date, v_ref, nullif(trim(coalesce(p_customer_ref, '')), ''), nullif(trim(coalesce(p_vehicle_ref, '')), ''),
    v_remarks, nullif(p_document, ''), p_parent,
    case when p_kind in ('limit_enhancement', 'limit_reduction', 'limit_renewal') or (p_kind = 'reversal' and par.kind in ('initial_limit', 'limit_enhancement', 'limit_reduction', 'limit_renewal')) then v_before end,
    case when p_kind in ('limit_enhancement', 'limit_reduction', 'limit_renewal') or (p_kind = 'reversal' and par.kind in ('initial_limit', 'limit_enhancement', 'limit_reduction', 'limit_renewal')) then v_after end,
    case when p_kind = 'limit_renewal' then p_valid_to end,
    case when p_kind = 'limit_renewal' then coalesce(acc.valid_to, 'infinity') end,
    v_reason, p_client_key, (select auth.uid()), private.actor_name(),
    case when v_verified then (select auth.uid()) end, case when v_verified then private.actor_name() end, case when v_verified then now() end)
  returning id into v_id;
  exception when unique_violation then
    -- the same form submitted twice at the same moment: return the entry that was saved
    select id into v_existing from public.rc_ledger where client_key = p_client_key;
    if v_existing is not null then return v_existing; end if;
    raise;
  end;
  perform set_config('lw.rc', 'off', true);

  perform private.rc_notify(acc.partner_id, v_aud, v_label || ' · ' || acc.account_name,
    private.rc_inr(v_amount) || coalesce(' · ref ' || v_ref, '') || case when v_reason is not null then ' · owner exception' else '' end, '/' || p_account);
  -- low-limit warning when the available limit first drops below the account's threshold
  if v_new_sanctioned > 0 and (v_new_sanctioned - v_new_outstanding) < v_new_sanctioned * acc.low_limit_pct / 100
     and not (f.sanctioned > 0 and f.available < f.sanctioned * acc.low_limit_pct / 100) then
    perform private.rc_notify(acc.partner_id, 'all', 'Low RC limit · ' || acc.account_name,
      'Only ' || private.rc_inr(v_new_sanctioned - v_new_outstanding) || ' available of ' || private.rc_inr(v_new_sanctioned), '/' || p_account);
  end if;
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION public.rc_update_account(p_account uuid, p_name text, p_last4 text, p_branch text, p_category text, p_valid_from date, p_low_pct numeric, p_status text, p_reason text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare acc public.rc_accounts%rowtype;
begin
  select * into acc from public.rc_accounts where id = p_account for update;
  if not found or not private.rc_can_manage_limits(acc.partner_id) then raise exception 'You are not authorised to edit this RC account' using errcode = '42501'; end if;
  if p_status is distinct from acc.status then
    if not private.is_owner() then raise exception 'Only the owner can change the account status' using errcode = '42501'; end if;
    if p_status not in ('active', 'suspended', 'closed') then raise exception 'Unknown status'; end if;
    if coalesce(trim(p_reason), '') = '' then raise exception 'Enter the reason for changing the status'; end if;
  end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'Enter the RC account name'; end if;
  if p_last4 is not null and p_last4 <> '' and p_last4 !~ '^[0-9]{4}$' then raise exception 'Account number: enter only the last 4 digits'; end if;
  if p_low_pct is not null and not (p_low_pct between 0 and 100) then raise exception 'The alert level must be between 0 and 100 percent'; end if;
  if not private.rc_date_ok(p_valid_from) then raise exception 'Enter a valid date'; end if;
  update public.rc_accounts set account_name = trim(p_name), account_number_last4 = nullif(p_last4, ''), branch = nullif(trim(coalesce(p_branch, '')), ''),
    product_category = nullif(trim(coalesce(p_category, '')), ''), valid_from = p_valid_from, low_limit_pct = coalesce(p_low_pct, low_limit_pct),
    status = coalesce(p_status, status), notes = case when p_status is distinct from acc.status then trim(p_reason) else notes end
  where id = p_account;
  if p_status is distinct from acc.status then
    perform private.rc_notify(acc.partner_id, 'all', 'RC account ' || p_status || ' · ' || acc.account_name, trim(p_reason), '/' || p_account);
  end if;
end $function$;

commit;

-- =====================================================================
-- NOT APPLIED YET. Apply after 20261230000039_one_request.sql.
--
-- RC limits: the names the business uses, a fresh limit every month, and deleting an RC.
--
--   * Every RC limit renews by itself on the 1st of every month (India time): used starts again at zero and the full limit is
--     available. Nothing has to run for that: the figures of a month hold only the entries that belong to that month. A
--     repayment belongs to the month of the entry it pays back, so confirming one late never adds limit to the next month.
--     The expiry date, a suspension and an amount held back keep working as before. No entry is changed or removed.
--   * On the 1st the owner and the managers get a notice (rc_month_notice).
--   * The owner, and a manager who may change limits, can delete an RC with a reason. It leaves every list and total and nothing
--     can be recorded in it; its entries are kept, and it can be brought back exactly as it was.
--   * The same agreement number may come again on another day or with another amount; the same entry twice is still refused.
--     One DSA code may stand on several RCs of a finance partner.
--   * No existing row is changed by this file.
--
-- Rollback: supabase/proposed/rollback/20261231000040_rc_monthly_and_delete.sql
-- =====================================================================
begin;
set local lock_timeout = '5s';

-- ---------------------------------------------------------------- deleted RCs
create table public.rc_deleted (
  account_id uuid primary key references public.rc_accounts (id) on delete restrict,
  reason text not null check (char_length(reason) between 2 and 300),
  deleted_by uuid, deleted_by_name text not null, deleted_at timestamptz not null default now()
);
comment on table public.rc_deleted is 'RCs taken out of every list. The reason is only for the own staff, so it is not on rc_accounts, which finance partner staff can read.';
alter table public.rc_deleted enable row level security;
revoke all on public.rc_deleted from public, anon, authenticated;   -- read and written only by the functions below

create function private.rc_is_deleted(p_account uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.rc_deleted d where d.account_id = p_account)
$$;
revoke all on function private.rc_is_deleted(uuid) from public, anon;
grant execute on function private.rc_is_deleted(uuid) to authenticated, service_role;

-- who may not delete an RC does not see a deleted one either
alter policy "rc accounts: viewers read" on public.rc_accounts using ((select private.rc_can_view(partner_id)) and (not private.rc_is_deleted(id) or (select private.rc_can_manage_limits(partner_id))));
alter policy "rc ledger: viewers read" on public.rc_ledger using ((select private.rc_can_view(partner_id)) and exists (select 1 from public.rc_accounts a where a.id = account_id));
alter policy "rc documents list: viewers read" on public.rc_documents using ((select private.rc_can_view(partner_id)) and exists (select 1 from public.rc_accounts a where a.id = account_id));
alter policy "rc settlements: viewers read, drafts only own staff" on public.rc_settlements using ((select private.rc_can_view(partner_id)) and (status <> 'draft' or (select private.is_staff())) and exists (select 1 from public.rc_accounts a where a.id = account_id));
alter policy "rc settlement steps: viewers read" on public.rc_settlement_events using ((select private.rc_can_view(partner_id)) and exists (select 1 from public.rc_settlements s where s.id = settlement_id));

/** Nothing can be recorded in, or changed on, a deleted RC, whichever way it is tried. */
create function private.rc_not_deleted() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if private.rc_is_deleted((to_jsonb(new) ->> tg_argv[0])::uuid) then raise exception 'This RC is deleted. Bring it back first.'; end if;
  return new;
end $$;
revoke all on function private.rc_not_deleted() from public, anon, authenticated;
create trigger rc_accounts_not_deleted before update on public.rc_accounts for each row execute function private.rc_not_deleted('id');
create trigger rc_ledger_not_deleted before insert on public.rc_ledger for each row execute function private.rc_not_deleted('account_id');
create trigger rc_settlements_not_deleted before insert or update on public.rc_settlements for each row execute function private.rc_not_deleted('account_id');
create trigger rc_documents_not_deleted before insert on public.rc_documents for each row execute function private.rc_not_deleted('account_id');

create function public.rc_delete_account(p_account uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare acc public.rc_accounts%rowtype; v_reason text := trim(coalesce(p_reason, ''));
begin
  select * into acc from public.rc_accounts where id = p_account for update;
  if not found or not private.rc_can_manage_limits(acc.partner_id) then raise exception 'You are not authorised to delete this RC' using errcode = '42501'; end if;
  if char_length(v_reason) not between 2 and 300 then raise exception 'Enter the reason'; end if;
  insert into public.rc_deleted (account_id, reason, deleted_by, deleted_by_name) values (p_account, v_reason, (select auth.uid()), private.actor_name()) on conflict (account_id) do nothing;
  if not found then return; end if; -- it was deleted a moment ago
  insert into public.activity_logs (actor, actor_role, action, target) values (private.actor_name(), (select p.role from public.profiles p where p.id = (select auth.uid())), 'deleted the RC', acc.account_name || ' · ' || v_reason);
  perform private.rc_notify(acc.partner_id, 'staff', 'RC deleted · ' || acc.account_name, private.actor_name() || ' · ' || v_reason);
end $$;

/** Brings a deleted RC back with all its entries, documents and figures. */
create function public.rc_restore_account(p_account uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare acc public.rc_accounts%rowtype;
begin
  select * into acc from public.rc_accounts where id = p_account for update;
  if not found or not private.rc_can_manage_limits(acc.partner_id) then raise exception 'You are not authorised to bring this RC back' using errcode = '42501'; end if;
  delete from public.rc_deleted where account_id = p_account;
  if not found then return; end if;
  insert into public.activity_logs (actor, actor_role, action, target) values (private.actor_name(), (select p.role from public.profiles p where p.id = (select auth.uid())), 'brought back the RC', acc.account_name);
  perform private.rc_notify(acc.partner_id, 'staff', 'RC brought back · ' || acc.account_name, private.actor_name(), '/' || p_account);
end $$;

create function public.rc_deleted_accounts()
returns table (account_id uuid, partner_name text, account_name text, sanctioned numeric, reason text, deleted_by_name text, deleted_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select a.id, p.display_name, a.account_name, a.sanctioned_limit, d.reason, d.deleted_by_name, d.deleted_at
  from public.rc_deleted d join public.rc_accounts a on a.id = d.account_id join public.finance_partners p on p.id = a.partner_id
  where private.rc_can_manage_limits(a.partner_id) order by d.deleted_at desc
$$;

-- ---------------------------------------------------------------- figures of one month
/** The day an entry counts on: a repayment counts in the month of the entry it pays back, everything else on its own date. */
create function private.rc_counts_on(p_kind text, p_date date, p_parent uuid) returns date
language sql stable security definer set search_path = '' as $$
  select case when p_kind = 'confirmed_recovery' then coalesce((select p.txn_date from public.rc_ledger p where p.id = p_parent), p_date) else p_date end
$$;
/**
 * Figures for one account in the month of p_day. The limit is full again on the 1st, so used, waiting and available hold only the
 * entries of that month; utilized_total and recovered are the sums since the start.
 */
create function private.rc_figures(p_account uuid, p_day date,
  out sanctioned numeric, out utilized_total numeric, out recovered numeric, out pending_recovery numeric,
  out outstanding numeric, out available numeric, out utilization_pct numeric)
language sql stable security definer set search_path = '' as $$
  with e as (
    select l.id, l.kind, l.amount, l.parent_id, private.rc_is_reversed(l.id) as reversed,
      date_trunc('month', private.rc_counts_on(l.kind, l.txn_date, l.parent_id)) = date_trunc('month', p_day) as this_month
    from public.rc_ledger l where l.account_id = p_account and l.kind in ('utilization', 'confirmed_recovery', 'pending_recovery')
  ), f as (
    select a.sanctioned_limit as s, a.held_amount as h,
      coalesce((select sum(amount) from e where kind = 'utilization' and not reversed), 0) as ut,
      coalesce((select sum(amount) from e where kind = 'confirmed_recovery' and not reversed), 0) as rt,
      coalesce((select sum(amount) from e where kind = 'utilization' and not reversed and this_month), 0)
        - coalesce((select sum(amount) from e where kind = 'confirmed_recovery' and not reversed and this_month), 0) as o,
      coalesce((select sum(greatest(p.amount - coalesce((select sum(c.amount) from e c where c.parent_id = p.id and c.kind = 'confirmed_recovery'), 0), 0))
                from e p where p.kind = 'pending_recovery' and not p.reversed and p.this_month), 0) as pr
    from public.rc_accounts a where a.id = p_account
  )
  select s, ut, rt, pr, o, s - o - h, case when s > 0 then round(o / s * 100, 2) end from f
$$;
revoke all on function private.rc_figures(uuid, date), private.rc_counts_on(text, date, uuid) from public, anon, authenticated;
/** The figures of today. */
create or replace function private.rc_figures(p_account uuid,
  out sanctioned numeric, out utilized_total numeric, out recovered numeric, out pending_recovery numeric,
  out outstanding numeric, out available numeric, out utilization_pct numeric)
language sql stable security definer set search_path = '' as $$
  select f.sanctioned, f.utilized_total, f.recovered, f.pending_recovery, f.outstanding, f.available, f.utilization_pct
  from private.rc_figures(p_account, (now() at time zone 'Asia/Kolkata')::date) f
$$;

/** The notice on the 1st: which limits are full again. An RC that is suspended, expired or added today is left out. */
create function private.rc_month_notice(p_day date) returns void
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in select a.partner_id, p.display_name, string_agg(a.account_name || ' ' || private.rc_inr(f.available), ' · ' order by a.account_name) as list
           from public.rc_accounts a join public.finance_partners p on p.id = a.partner_id cross join lateral private.rc_figures(a.id, p_day) f
           where a.status = 'active' and not private.rc_is_deleted(a.id) and (a.valid_to is null or a.valid_to >= p_day) and (a.valid_from is null or a.valid_from <= p_day)
             and (a.created_at at time zone 'Asia/Kolkata')::date < p_day
           group by a.partner_id, p.display_name loop
    perform private.rc_notify(r.partner_id, 'staff', 'RC limit renewed · ' || r.display_name, left('Available from ' || to_char(p_day, 'FMDD Mon YYYY') || ': ' || r.list, 500));
  end loop;
end $$;
revoke all on function private.rc_month_notice(date) from public, anon, authenticated;

create or replace function private.rc_daily_checks() returns void language plpgsql security definer set search_path = '' as $$
declare a record; v_today date := (now() at time zone 'Asia/Kolkata')::date; v_stage text;
begin
  for a in select * from public.rc_accounts x where x.status <> 'closed' and x.valid_to is not null and not private.rc_is_deleted(x.id) loop
    v_stage := case when a.valid_to < v_today then 'expired' when a.valid_to <= v_today + 7 then '7d' when a.valid_to <= v_today + 30 then '30d' end;
    if v_stage is not null and v_stage is distinct from a.expiry_alert_stage then
      perform set_config('lw.rc', 'on', true);
      update public.rc_accounts set expiry_alert_stage = v_stage where id = a.id;
      perform set_config('lw.rc', 'off', true);
      perform private.rc_notify(a.partner_id, 'all',
        case v_stage when 'expired' then 'RC limit expired · ' else 'RC limit expiring · ' end || a.account_name,
        case v_stage when 'expired' then 'Expired on ' else 'Valid until ' end || to_char(a.valid_to, 'DD Mon YYYY') || ' — renew the limit to keep using it.', '/' || a.id);
    end if;
  end loop;
  if extract(day from v_today) = 1 then perform private.rc_month_notice(v_today); end if;
end $$;

create or replace function public.automation_rc_alerts() returns jsonb
language sql stable security definer set search_path = '' as $$
  with a as (
    select acc.*, f.*, p.display_name as partner_name,
      case when acc.valid_to is null then null else acc.valid_to - (now() at time zone 'Asia/Kolkata')::date end as days_left
    from public.rc_accounts acc cross join lateral private.rc_figures(acc.id) f join public.finance_partners p on p.id = acc.partner_id
    where acc.status <> 'closed' and not private.rc_is_deleted(acc.id)
  )
  select jsonb_build_object('generated_at', now(), 'mode', (select mode from public.automation_settings where id), 'site_url', (select site_url from public.automation_settings where id),
    'templates', (select templates from public.automation_settings where id),
    'items', coalesce(jsonb_agg(jsonb_build_object(
      'dedupe_key', 'rc-daily:' || a.id || ':' || (now() at time zone 'Asia/Kolkata')::date,
      'record', jsonb_build_object('account_id', a.id, 'account_name', a.account_name, 'partner_id', a.partner_id, 'partner_name', a.partner_name,
        'sanctioned', a.sanctioned, 'outstanding', a.outstanding, 'available', a.available, 'recovered', a.recovered, 'pending_recovery', a.pending_recovery,
        'utilization_pct', a.utilization_pct, 'low_limit_pct', a.low_limit_pct, 'valid_to', a.valid_to, 'days_left', a.days_left,
        'is_low', a.sanctioned > 0 and a.available <= a.sanctioned * a.low_limit_pct / 100,
        'is_expiring', a.days_left is not null and a.days_left between 0 and 30, 'is_expired', a.days_left is not null and a.days_left < 0,
        'has_pending_recovery', a.pending_recovery > 0, 'link', '/rc/' || a.id),
      'recipients', jsonb_build_object('owner', private.au_owner(), 'rc_managers', private.au_rc_managers(a.partner_id), 'partners', private.au_partner_members(a.partner_id))
    )), '[]'::jsonb))
  from a
  where (a.sanctioned > 0 and a.available <= a.sanctioned * a.low_limit_pct / 100) or (a.days_left is not null and a.days_left <= 30) or a.pending_recovery > 0
$$;

create or replace function public.rc_overview()
returns table (account_id uuid, partner_id uuid, partner_name text, account_name text, account_number_last4 text, branch text, product_category text,
  status text, valid_from date, valid_to date, low_limit_pct numeric, sanctioned numeric, utilized_total numeric, recovered numeric,
  pending_recovery numeric, outstanding numeric, available numeric, utilization_pct numeric, is_low boolean, days_to_expiry integer,
  can_record boolean, can_verify boolean, can_manage_limits boolean,
  facility_ref text, category_ids uuid[], product_ids uuid[], interest_rate numeric, repayment_terms text, overdraft_limit numeric, held_amount numeric, internal_notes text)
language sql stable security definer set search_path = '' as $$
  select a.id, a.partner_id, p.display_name, a.account_name, a.account_number_last4, a.branch, coalesce(private.rc_category_names(a.category_ids), a.product_category), a.status, a.valid_from, a.valid_to,
    a.low_limit_pct, f.sanctioned, f.utilized_total, f.recovered, f.pending_recovery, f.outstanding, f.available, f.utilization_pct,
    (f.sanctioned > 0 and f.available < f.sanctioned * a.low_limit_pct / 100),
    case when a.valid_to is not null then a.valid_to - (now() at time zone 'Asia/Kolkata')::date end,
    private.rc_can_record(a.partner_id), private.rc_can_verify(a.partner_id), private.rc_can_manage_limits(a.partner_id),
    a.facility_ref, a.category_ids, a.product_ids, a.interest_rate, a.repayment_terms, a.overdraft_limit, a.held_amount,
    case when private.is_staff() then (select n.notes from public.rc_account_notes n where n.account_id = a.id) end
  from public.rc_accounts a
  join public.finance_partners p on p.id = a.partner_id
  cross join lateral private.rc_figures(a.id) f
  where private.rc_can_view(a.partner_id) and not private.rc_is_deleted(a.id)
  order by p.display_name, a.account_name
$$;

-- ---------------------------------------------------------------- recording
create or replace function public.rc_record(p_account uuid, p_kind text, p_amount numeric, p_txn_date date,
  p_reference text default null, p_customer_ref text default null, p_vehicle_ref text default null, p_remarks text default null,
  p_document text default null, p_parent uuid default null, p_valid_to date default null, p_exception_reason text default null,
  p_client_key uuid default null, p_category uuid default null, p_product uuid default null, p_product_name text default null,
  p_invoice_no text default null, p_invoice_date date default null, p_employee uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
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
  v_gone numeric;                                   -- what was already restored of the settlement being confirmed
  v_category uuid := p_category; v_product text := nullif(trim(coalesce(p_product_name, '')), ''); v_invoice text := nullif(trim(coalesce(p_invoice_no, '')), '');
  v_employee text; v_twin text;
  v_label text; v_aud text := 'all';
  v_day date := v_today; v_now boolean; v_month text := '';      -- the month this entry counts in
begin
  if p_client_key is not null then
    select id into v_existing from public.rc_ledger where client_key = p_client_key;
    if v_existing is not null then return v_existing; end if;
  end if;

  -- one writer at a time per account
  select * into acc from public.rc_accounts where id = p_account for update;
  if not found or not private.rc_can_view(acc.partner_id) or private.rc_is_deleted(p_account) then raise exception 'RC account not found' using errcode = '42501'; end if;
  if p_client_key is not null then -- the same form sent twice: the second one waited for the lock and finds the entry of the first
    select id into v_existing from public.rc_ledger where client_key = p_client_key;
    if v_existing is not null then return v_existing; end if;
  end if;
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
  if p_txn_date is null or not private.rc_date_ok(p_txn_date) or p_txn_date > v_today then raise exception 'Enter the date (not in the future)'; end if;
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
  if acc.status = 'suspended' and p_kind = 'utilization' and v_reason is null then raise exception 'This RC account is suspended. New utilization needs an owner exception.'; end if;

  -- the limit starts again on the 1st of every month: an entry counts in the month it belongs to, and is checked against that month
  if p_kind in ('utilization', 'pending_recovery') then v_day := p_txn_date;
  elsif p_parent is not null then
    select * into par from public.rc_ledger where id = p_parent and account_id = p_account;
    if p_txn_date < par.txn_date then raise exception 'The date cannot be before the entry itself (%)', to_char(par.txn_date, 'DD Mon YYYY'); end if;
    if par.kind in ('utilization', 'pending_recovery', 'confirmed_recovery') then v_day := private.rc_counts_on(par.kind, par.txn_date, par.parent_id); end if;
  elsif p_kind = 'confirmed_recovery' then v_day := p_txn_date; end if;
  v_now := date_trunc('month', v_day) = date_trunc('month', v_today);
  if not v_now then v_month := ' in ' || to_char(v_day, 'FMMonth YYYY'); end if;
  select * into f from private.rc_figures(p_account, v_day);
  v_before := acc.sanctioned_limit;
  v_after := acc.sanctioned_limit;
  v_new_outstanding := f.outstanding;
  v_new_sanctioned := acc.sanctioned_limit;

  if p_kind = 'utilization' then
    if acc.valid_from is not null and p_txn_date < acc.valid_from and v_reason is null then raise exception 'This RC limit starts on %', to_char(acc.valid_from, 'DD Mon YYYY'); end if;
    if acc.valid_to is not null and acc.valid_to < p_txn_date and v_reason is null then raise exception 'This RC limit expired on %. Renew it first, or the owner can approve an exception.', to_char(acc.valid_to, 'DD Mon YYYY'); end if;
    -- is this product covered? an account without categories covers every product
    if p_product is not null then
      select x.category_id, coalesce(v_product, x.name) into v_category, v_product from public.rc_products x where x.id = p_product;
      if not found then raise exception 'Choose the product from the list'; end if;
      if p_category is not null and p_category <> v_category then raise exception 'This product belongs to another category'; end if;
    end if;
    if v_category is null and cardinality(acc.category_ids) = 1 then v_category := acc.category_ids[1]; end if;
    if v_category is null and cardinality(acc.category_ids) > 1 then raise exception 'Choose the product category'; end if;
    if v_category is not null and not exists (select 1 from public.rc_categories c where c.id = v_category) then raise exception 'Choose the product category from the list'; end if;
    if cardinality(acc.category_ids) > 0 and not v_category = any (acc.category_ids) then
      raise exception 'This RC account does not cover %. It covers: %', (select c.name from public.rc_categories c where c.id = v_category), private.rc_category_names(acc.category_ids);
    end if;
    -- only some products of a category can be allowed
    if exists (select 1 from public.rc_products x where x.id = any (acc.product_ids) and x.category_id = v_category) and (p_product is null or not p_product = any (acc.product_ids)) then
      raise exception 'This RC account covers only: %', (select string_agg(x.name, ', ' order by x.name) from public.rc_products x where x.id = any (acc.product_ids) and x.category_id = v_category);
    end if;
    if not private.rc_date_ok(p_invoice_date) or p_invoice_date > v_today then raise exception 'Enter the sanctioned date (not in the future)'; end if;
    if v_invoice is not null then
      select l.txn_no into v_twin from public.rc_ledger l where l.account_id = p_account and l.kind = 'utilization' and lower(l.invoice_no) = lower(v_invoice) and not private.rc_is_reversed(l.id) limit 1;
      if v_twin is not null then raise exception 'Loan account number % is already recorded in this RC (%)', v_invoice, v_twin; end if;
    end if;
    if p_employee is not null then
      select e.name || ' · ' || e.code into v_employee from public.employees e where e.id = p_employee;
      if v_employee is null then raise exception 'Choose the responsible company employee from the list'; end if;
    end if;
    v_new_outstanding := f.outstanding + v_amount;
    v_label := 'Limit used';

  elsif p_kind = 'pending_recovery' then
    if v_amount > f.outstanding - f.pending_recovery then
      raise exception 'This is more than the amount that is used% (%)', v_month, private.rc_inr(greatest(f.outstanding - f.pending_recovery, 0));
    end if;
    v_label := 'Utilization of limit to confirm'; v_aud := 'verifiers';

  elsif p_kind = 'confirmed_recovery' then
    if p_parent is not null then
      select * into par from public.rc_ledger where id = p_parent and account_id = p_account for update;
      if not found or par.kind <> 'pending_recovery' then raise exception 'Choose an open settlement of this account to confirm'; end if;
      if private.rc_is_reversed(par.id) then raise exception 'This settlement was rejected'; end if;
      -- a settlement can be restored in parts; a part that was taken back later does not become open again
      v_gone := coalesce((select sum(c.amount) from public.rc_ledger c where c.parent_id = par.id and c.kind = 'confirmed_recovery'), 0);
      if par.amount - v_gone <= 0 then raise exception 'This settlement is already restored'; end if;
      if par.created_by = (select auth.uid()) and not private.is_owner() then raise exception 'Another authorised person must confirm a settlement you recorded'; end if;
      v_amount := coalesce(p_amount, par.amount - v_gone);
      if v_amount = 0 or v_amount > par.amount - v_gone then raise exception 'Only % of this settlement is still open', private.rc_inr(par.amount - v_gone); end if;
      if v_ref is null then v_ref := par.reference; end if;
    else
      -- without a submitted settlement nobody else would check it, so only the owner may do that
      if not private.is_owner() then raise exception 'Record a settlement first. Another authorised person then confirms it.' using errcode = '42501'; end if;
      if not private.rc_amount_ok(v_amount) or v_amount = 0 then raise exception 'Enter a valid amount (up to 2 decimals)'; end if;
      if v_amount > f.outstanding - f.pending_recovery then
        raise exception 'This is more than the amount that is used% (%)', v_month, private.rc_inr(greatest(f.outstanding - f.pending_recovery, 0));
      end if;
    end if;
    v_new_outstanding := f.outstanding - v_amount;
    v_verified := true;
    v_label := 'Limit available again';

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
      if v_new_outstanding < 0 then raise exception 'More is settled than would remain after this correction. Correct the settlement first.'; end if;
      if v_new_outstanding < f.pending_recovery then raise exception 'Reject or restore the open settlements first: the utilised amount would fall below them'; end if;
    elsif par.kind = 'pending_recovery' then
      v_amount := par.amount - coalesce((select sum(c.amount) from public.rc_ledger c where c.parent_id = par.id and c.kind = 'confirmed_recovery'), 0);
      if v_amount <= 0 then raise exception 'This settlement is already restored. Correct the restoration instead.'; end if;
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
  v_new_available := v_new_sanctioned - v_new_outstanding - acc.held_amount;
  -- never below zero, except for the overdraft the owner has allowed on this account; an entry that improves the balance is never stopped
  if v_new_available < -acc.overdraft_limit and v_new_available < f.available then
    if p_kind = 'utilization' then
      raise exception 'Not enough RC limit%. Available: %. This entry: %. Short by %.', v_month, private.rc_inr(greatest(f.available, 0) + acc.overdraft_limit), private.rc_inr(v_amount), private.rc_inr(-acc.overdraft_limit - v_new_available);
    end if;
    raise exception 'The available limit would fall to % below zero. Settle first, or the owner can allow an overdraft on this account.', private.rc_inr(-v_new_available);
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
  insert into public.rc_ledger (account_id, partner_id, kind, amount, txn_date, reference, customer_ref, vehicle_ref, remarks, document_path, parent_id, category_id, product_id, product_name, invoice_no, invoice_date, employee_id, employee_name,
    limit_before, limit_after, valid_to_after, valid_to_before, exception_reason, client_key, created_by, created_by_name, verified_by, verified_by_name, verified_at)
  values (p_account, acc.partner_id, p_kind, v_amount, p_txn_date, v_ref, nullif(trim(coalesce(p_customer_ref, '')), ''), nullif(trim(coalesce(p_vehicle_ref, '')), ''),
    v_remarks, nullif(p_document, ''), p_parent,
    case when p_kind = 'utilization' then v_category end, case when p_kind = 'utilization' then p_product end, case when p_kind = 'utilization' then v_product end,
    case when p_kind = 'utilization' then v_invoice end, case when p_kind = 'utilization' then p_invoice_date end, case when p_kind = 'utilization' then p_employee end, v_employee,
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
  if p_kind = 'pending_recovery' then
    perform private.rc_notify(acc.partner_id, 'partner', v_label || ' · ' || acc.account_name, private.rc_inr(v_amount) || coalesce(' · ref ' || v_ref, ''), '/' || p_account);
  end if;
  -- low-limit warning when the available limit first drops below the account's threshold
  if v_now and v_new_sanctioned > 0 and v_new_available < v_new_sanctioned * acc.low_limit_pct / 100
     and not (f.sanctioned > 0 and f.available < f.sanctioned * acc.low_limit_pct / 100) then
    perform private.rc_notify(acc.partner_id, 'all', 'Low RC limit · ' || acc.account_name,
      'Only ' || private.rc_inr(v_new_available) || ' available of ' || private.rc_inr(v_new_sanctioned), '/' || p_account);
  end if;
  return v_id;
end $$;

-- ---------------------------------------------------------------- adding and changing an RC
create or replace function public.rc_create_account(p_partner uuid, p_name text, p_limit numeric, p_txn_date date,
  p_last4 text default null, p_branch text default null, p_category text default null, p_valid_from date default null, p_valid_to date default null,
  p_low_pct numeric default 10, p_reference text default null, p_remarks text default null, p_document text default null, p_client_key uuid default null,
  p_facility_ref text default null, p_categories uuid[] default null, p_products uuid[] default null, p_interest numeric default null, p_terms text default null, p_notes text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_acc uuid; v_existing uuid; v_lists record;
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
  if p_interest is not null and not (p_interest between 0 and 100) then raise exception 'The interest rate must be between 0 and 100 percent'; end if;
  if not (private.rc_date_ok(p_valid_from) and private.rc_date_ok(p_valid_to)) then raise exception 'Enter valid dates'; end if;
  if p_valid_to < p_valid_from then raise exception 'The expiry date must be after the start date'; end if;
  if p_txn_date is null or not private.rc_date_ok(p_txn_date) or p_txn_date > (now() at time zone 'Asia/Kolkata')::date then raise exception 'Enter the sanction date (not in the future)'; end if;
  if p_last4 is not null and p_last4 !~ '^[0-9]{4}$' then raise exception 'Account number: enter only the last 4 digits'; end if;
  if nullif(p_document, '') is not null and p_document not like p_partner::text || '/%' then raise exception 'The supporting document belongs to another finance partner'; end if;
  if nullif(trim(p_facility_ref), '') is not null and exists (select 1 from public.rc_accounts a where a.partner_id = p_partner and lower(a.facility_ref) = lower(trim(p_facility_ref)) and lower(a.account_name) = lower(trim(p_name)) and a.status <> 'closed' and not private.rc_is_deleted(a.id)) then
    raise exception 'This RC is already there: % (DSA code %)', trim(p_name), trim(p_facility_ref);
  end if;
  select * into v_lists from private.rc_clean_products(p_categories, p_products);
  perform set_config('lw.rc', 'on', true);
  insert into public.rc_accounts (partner_id, account_name, account_number_last4, branch, product_category, valid_from, valid_to, low_limit_pct, status, created_by, sanctioned_limit,
    facility_ref, category_ids, product_ids, interest_rate, repayment_terms)
  values (p_partner, trim(p_name), nullif(p_last4, ''), nullif(trim(coalesce(p_branch, '')), ''), coalesce(left(private.rc_category_names(v_lists.categories), 80), nullif(trim(coalesce(p_category, '')), '')),
          p_valid_from, p_valid_to, coalesce(p_low_pct, 10), 'active', private.actor_name(), p_limit,
          nullif(trim(p_facility_ref), ''), v_lists.categories, v_lists.products, p_interest, nullif(trim(p_terms), ''))
  returning id into v_acc;
  insert into public.rc_ledger (account_id, partner_id, kind, amount, txn_date, reference, remarks, document_path, limit_before, limit_after, client_key, created_by, created_by_name)
  values (v_acc, p_partner, 'initial_limit', p_limit, p_txn_date, nullif(trim(coalesce(p_reference, '')), ''), nullif(trim(coalesce(p_remarks, '')), ''),
          nullif(p_document, ''), 0, p_limit, p_client_key, (select auth.uid()), private.actor_name());
  perform set_config('lw.rc', 'off', true);
  if nullif(trim(p_notes), '') is not null then insert into public.rc_account_notes (account_id, notes, updated_by_name) values (v_acc, trim(p_notes), private.actor_name()); end if;
  perform private.rc_notify(p_partner, 'all', 'New RC added', trim(p_name) || ' · sanctioned ' || private.rc_inr(p_limit), '/' || v_acc);
  return v_acc;
end $$;

create or replace function public.rc_save_details(p_account uuid, p_name text, p_last4 text, p_branch text, p_valid_from date, p_low_pct numeric, p_status text, p_reason text,
  p_facility_ref text, p_categories uuid[], p_products uuid[], p_interest numeric, p_terms text, p_notes text, p_overdraft numeric, p_held numeric, p_valid_to date default null)
returns void language plpgsql security definer set search_path = '' as $$
declare acc public.rc_accounts%rowtype; f record; v_lists record; v_changed boolean; v_free numeric;
begin
  select * into acc from public.rc_accounts where id = p_account for update;
  if not found or not private.rc_can_manage_limits(acc.partner_id) then raise exception 'You are not authorised to edit this RC account' using errcode = '42501'; end if;
  if p_interest is not null and not (p_interest between 0 and 100) then raise exception 'The interest rate must be between 0 and 100 percent'; end if;
  if not private.rc_amount_ok(p_overdraft) or not private.rc_amount_ok(p_held) then raise exception 'Enter a valid amount (up to 2 decimals)'; end if;
  if not private.rc_date_ok(p_valid_to) then raise exception 'Enter valid dates'; end if;
  if acc.valid_to is not null and p_valid_to is not null and p_valid_to <> acc.valid_to then raise exception 'Use “Renew limit” to change the expiry date'; end if;
  if coalesce(p_valid_to, acc.valid_to) < p_valid_from then raise exception 'The expiry date must be after the start date'; end if;
  if nullif(trim(p_facility_ref), '') is not null and exists (select 1 from public.rc_accounts a where a.id <> acc.id and a.partner_id = acc.partner_id and lower(a.facility_ref) = lower(trim(p_facility_ref)) and lower(a.account_name) = lower(trim(p_name)) and a.status <> 'closed' and not private.rc_is_deleted(a.id)) then
    raise exception 'This RC is already there: % (DSA code %)', trim(p_name), trim(p_facility_ref);
  end if;
  if p_overdraft <> acc.overdraft_limit and not private.is_owner() then raise exception 'Only the owner can allow an overdraft' using errcode = '42501'; end if;
  v_changed := p_overdraft <> acc.overdraft_limit or p_held <> acc.held_amount;
  if v_changed and nullif(trim(p_reason), '') is null then raise exception 'Enter the reason for this change'; end if;
  select * into f from private.rc_figures(p_account);
  v_free := f.sanctioned - f.outstanding - p_held;
  if v_free < -p_overdraft and (p_held > acc.held_amount or p_overdraft < acc.overdraft_limit) then
    raise exception 'The available limit would fall to % below zero. Settle first or enter a smaller amount.', private.rc_inr(-v_free);
  end if;
  select * into v_lists from private.rc_clean_products(p_categories, p_products);
  perform public.rc_update_account(p_account, p_name, p_last4, p_branch, coalesce(left(private.rc_category_names(v_lists.categories), 80), case when cardinality(acc.category_ids) = 0 then acc.product_category end), p_valid_from, p_low_pct, p_status, p_reason);
  update public.rc_accounts set facility_ref = nullif(trim(p_facility_ref), ''), category_ids = v_lists.categories, product_ids = v_lists.products, interest_rate = p_interest,
    repayment_terms = nullif(trim(p_terms), ''), overdraft_limit = p_overdraft, held_amount = p_held, valid_to = coalesce(acc.valid_to, p_valid_to)
  where id = p_account;
  if nullif(trim(p_notes), '') is null then delete from public.rc_account_notes where account_id = p_account;
  else insert into public.rc_account_notes (account_id, notes, updated_by_name) values (p_account, trim(p_notes), private.actor_name())
    on conflict (account_id) do update set notes = excluded.notes, updated_by_name = excluded.updated_by_name, updated_at = now() where rc_account_notes.notes is distinct from excluded.notes; end if;
  if v_changed then -- the reason is only for the own staff: finance partner staff can read rc_accounts
    insert into public.activity_logs (actor, actor_role, action, target) values (private.actor_name(), (select p.role from public.profiles p where p.id = (select auth.uid())), 'changed the held or overdraft amount of',
      acc.account_name || ': ' || private.rc_inr(p_held) || ' / ' || private.rc_inr(p_overdraft) || ' · ' || trim(p_reason));
    perform private.rc_notify(acc.partner_id, 'staff', 'RC limit held back or overdraft changed · ' || acc.account_name,
      'Held back ' || private.rc_inr(p_held) || ' · overdraft ' || private.rc_inr(p_overdraft) || ' · ' || trim(p_reason), '/' || p_account);
  end if;
end $$;

-- ---------------------------------------------------------------- utilization of limit (a used amount that is available again)
create or replace function public.rc_save_settlement(p_id uuid, p_account uuid, p_amount numeric, p_payment_date date, p_reference text, p_remarks text, p_document text, p_submit boolean, p_client_key uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare acc public.rc_accounts%rowtype; v_id uuid; v_ref text := nullif(trim(coalesce(p_reference, '')), ''); v_twin text;
begin
  if p_id is null and p_client_key is not null then
    select s.id into v_id from public.rc_settlements s where s.client_key = p_client_key;
    if v_id is not null then return v_id; end if;
  end if;
  select * into acc from public.rc_accounts where id = p_account for update; -- one writer at a time per account
  if not found or not private.rc_can_record(acc.partner_id) then raise exception 'You are not authorised to record RC transactions for this finance partner' using errcode = '42501'; end if;
  if acc.status = 'closed' then raise exception 'This RC account is closed'; end if;
  if not private.rc_amount_ok(p_amount) or p_amount = 0 then raise exception 'Enter a valid amount (up to 2 decimals)'; end if;
  if p_payment_date is null or not private.rc_date_ok(p_payment_date) or p_payment_date > (now() at time zone 'Asia/Kolkata')::date then raise exception 'Enter the limit set-up date (not in the future)'; end if;
  if nullif(p_document, '') is not null and p_document not like acc.partner_id::text || '/' || p_account::text || '/%' then raise exception 'The supporting document belongs to another RC account'; end if;
  if p_id is null then
    begin
      insert into public.rc_settlements (account_id, partner_id, amount, payment_date, reference, remarks, document_path, client_key, created_by, created_by_name)
      values (p_account, acc.partner_id, p_amount, p_payment_date, v_ref, nullif(trim(p_remarks), ''), nullif(p_document, ''), p_client_key, (select auth.uid()), private.actor_name()) returning id into v_id;
    exception when unique_violation then
      select s.id into v_id from public.rc_settlements s where s.client_key = p_client_key;
      if v_id is not null then return v_id; end if;
      raise;
    end;
  else
    update public.rc_settlements set amount = p_amount, payment_date = p_payment_date, reference = v_ref, remarks = nullif(trim(p_remarks), ''), document_path = coalesce(nullif(p_document, ''), document_path)
    where id = p_id and account_id = p_account and status = 'draft' returning id into v_id;
    if v_id is null then raise exception 'This entry is already submitted'; end if;
  end if;
  if p_submit then
    if v_ref is null then raise exception 'Enter the agreement number'; end if;
    select s.settlement_no into v_twin from public.rc_settlements s where s.account_id = p_account and s.id <> v_id and lower(s.reference) = lower(v_ref) and s.amount = p_amount and s.payment_date = p_payment_date
      and s.status not in ('draft', 'rejected') limit 1; -- one agreement can come again on another day or with another amount
    if v_twin is not null then raise exception 'This is already recorded (%)', v_twin; end if;
    perform set_config('lw.rc_settlement', v_id::text, true);
    perform public.rc_record(p_account, 'pending_recovery', p_amount, p_payment_date, v_ref, null, null, p_remarks, (select s.document_path from public.rc_settlements s where s.id = v_id));
    perform set_config('lw.rc_settlement', '', true);
  end if;
  return v_id;
end $$;

do $$ declare f text; begin
  foreach f in array array['public.rc_delete_account(uuid,text)', 'public.rc_restore_account(uuid)', 'public.rc_deleted_accounts()'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
commit;

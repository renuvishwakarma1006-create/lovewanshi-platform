-- =====================================================================
-- RC Limit Management
--
--  * The owner and authorised managers record every official RC figure.
--  * LOVEWANSHI employees with access, and finance-partner employees for their own
--    company, have read-only access.
--  * Figures come only from an append-only ledger (rc_ledger). Nothing is ever
--    updated or deleted; mistakes are corrected with reversal entries.
--  * Every write goes through a security-definer function that locks the RC account
--    row, so concurrent updates are applied one at a time.
--
-- Reuses rc_accounts, finance_partners, finance_partner_members, finance_audit_log and
-- notifications. The earlier two-sided drawdown/settlement approval tables
-- (rc_transactions, rc_settlement_requests; both empty) are kept but made read-only:
-- their write functions can no longer be called.
-- =====================================================================

-- ---------------------------------------------------------------- RC accounts: extra details
alter table public.rc_accounts
  add column if not exists branch text check (branch is null or char_length(branch) <= 120),
  add column if not exists product_category text check (product_category is null or char_length(product_category) <= 80),
  add column if not exists low_limit_pct numeric(5,2) not null default 10 check (low_limit_pct >= 0 and low_limit_pct <= 100),
  add column if not exists expiry_alert_stage text check (expiry_alert_stage is null or expiry_alert_stage in ('30d', '7d', 'expired'));
alter table public.rc_accounts alter column sanctioned_limit type numeric(14,2);
alter table public.rc_accounts alter column sanctioned_limit set default 0;

-- the sanctioned limit changes only through the ledger functions
create or replace function private.guard_rc_account()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if current_setting('lw.rc', true) = 'on' then return new; end if;
  if tg_op = 'INSERT' then
    if new.sanctioned_limit <> 0 then raise exception 'Set the sanctioned limit with an RC ledger entry'; end if;
    return new;
  end if;
  if new.sanctioned_limit is distinct from old.sanctioned_limit or new.partner_id is distinct from old.partner_id then
    raise exception 'RC limits change only through RC ledger entries';
  end if;
  return new;
end $$;
drop trigger if exists rc_accounts_guard on public.rc_accounts;
create trigger rc_accounts_guard before insert or update on public.rc_accounts for each row execute function private.guard_rc_account();

-- ---------------------------------------------------------------- who may see / record what
create table public.rc_access (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.finance_partners(id) on delete cascade,
  manager_id uuid references public.managers(id) on delete cascade,
  employee_id uuid references public.employees(id) on delete cascade,
  can_record boolean not null default false,
  can_verify boolean not null default false,
  can_manage_limits boolean not null default false,
  granted_by uuid references auth.users(id) on delete set null,
  granted_at timestamptz not null default now(),
  check ((manager_id is null) <> (employee_id is null)),
  check (employee_id is null or not (can_record or can_verify or can_manage_limits)),
  unique (partner_id, manager_id),
  unique (partner_id, employee_id)
);
create index rc_access_manager_idx on public.rc_access (manager_id);
create index rc_access_employee_idx on public.rc_access (employee_id);
create index rc_access_granted_by_idx on public.rc_access (granted_by);
alter table public.rc_access enable row level security;

create or replace function private.rc_can_view(p_partner uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.is_owner()
    or p_partner = private.my_partner_id()
    or exists (select 1 from public.rc_access a where a.partner_id = p_partner
               and (a.manager_id = private.my_manager_id() or a.employee_id = private.my_employee_id())), false)
$$;
create or replace function private.rc_can_record(p_partner uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.is_owner()
    or exists (select 1 from public.rc_access a where a.partner_id = p_partner and a.manager_id = private.my_manager_id() and a.can_record), false)
$$;
create or replace function private.rc_can_verify(p_partner uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.is_owner()
    or exists (select 1 from public.rc_access a where a.partner_id = p_partner and a.manager_id = private.my_manager_id() and a.can_verify), false)
$$;
create or replace function private.rc_can_manage_limits(p_partner uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.is_owner()
    or exists (select 1 from public.rc_access a where a.partner_id = p_partner and a.manager_id = private.my_manager_id() and a.can_manage_limits), false)
$$;

create policy "rc access: owner and own rows" on public.rc_access for select to authenticated
  using ((select private.is_owner()) or manager_id = (select private.my_manager_id()) or employee_id = (select private.my_employee_id()));

-- ---------------------------------------------------------------- the ledger
create sequence public.rc_ledger_seq;
create table public.rc_ledger (
  id uuid primary key default gen_random_uuid(),
  seq bigint generated always as identity unique,  -- strict entry order (several entries can share a timestamp)
  txn_no text not null unique default ('RC-' || lpad(nextval('public.rc_ledger_seq')::text, 6, '0')),
  account_id uuid not null references public.rc_accounts(id) on delete restrict,
  partner_id uuid not null references public.finance_partners(id) on delete restrict,
  kind text not null check (kind in ('initial_limit', 'limit_enhancement', 'limit_reduction', 'limit_renewal',
                                     'utilization', 'pending_recovery', 'confirmed_recovery', 'reversal')),
  amount numeric(14,2) not null check (amount >= 0 and (amount > 0 or kind in ('limit_renewal', 'initial_limit'))),
  txn_date date not null,
  reference text check (reference is null or char_length(reference) <= 120),
  customer_ref text check (customer_ref is null or char_length(customer_ref) <= 160),
  vehicle_ref text check (vehicle_ref is null or char_length(vehicle_ref) <= 160),
  remarks text check (remarks is null or char_length(remarks) <= 1000),
  document_path text check (document_path is null or char_length(document_path) <= 400),
  parent_id uuid references public.rc_ledger(id) on delete restrict,
  limit_before numeric(14,2),
  limit_after numeric(14,2),
  valid_to_after date,
  exception_reason text check (exception_reason is null or char_length(exception_reason) <= 500),
  client_key uuid unique,
  created_by uuid references auth.users(id) on delete set null,
  created_by_name text not null,
  verified_by uuid references auth.users(id) on delete set null,
  verified_by_name text,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  check (kind <> 'reversal' or parent_id is not null),
  check (kind not in ('initial_limit', 'limit_enhancement', 'limit_reduction', 'limit_renewal') or (limit_before is not null and limit_after is not null)),
  check (kind <> 'limit_renewal' or valid_to_after is not null)
);
create index rc_ledger_account_idx on public.rc_ledger (account_id, created_at);
create index rc_ledger_partner_idx on public.rc_ledger (partner_id, txn_date);
create index rc_ledger_parent_idx on public.rc_ledger (parent_id);
create index rc_ledger_created_by_idx on public.rc_ledger (created_by);
create index rc_ledger_verified_by_idx on public.rc_ledger (verified_by);
-- an entry can be reversed once, and a pending recovery confirmed once
create unique index rc_ledger_one_reversal on public.rc_ledger (parent_id) where kind = 'reversal';
create unique index rc_ledger_one_confirmation on public.rc_ledger (parent_id) where kind = 'confirmed_recovery';
alter table public.rc_ledger enable row level security;
create policy "rc ledger: viewers read" on public.rc_ledger for select to authenticated using ((select private.rc_can_view(partner_id)));

-- append-only: no update or delete from the application. The only exception is a deliberate
-- maintenance session by a database administrator (never the website's API connection), used
-- to remove clearly marked test data.
create or replace function private.rc_ledger_immutable()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_setting('lw.maintenance', true) = 'on' and session_user <> 'authenticator' then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  raise exception 'RC ledger and audit entries cannot be changed or deleted. Record a reversal instead.';
end $$;
create trigger rc_ledger_no_update before update or delete on public.rc_ledger for each row execute function private.rc_ledger_immutable();
create trigger rc_ledger_no_truncate before truncate on public.rc_ledger for each statement execute function private.rc_ledger_immutable();
create trigger rc_ledger_audit after insert on public.rc_ledger for each row execute function private.finance_audit();
create trigger rc_access_audit after insert or update or delete on public.rc_access for each row execute function private.finance_audit();

-- the audit log itself is append-only as well
create trigger finance_audit_log_no_update before update or delete on public.finance_audit_log for each row execute function private.rc_ledger_immutable();

-- staff with RC access can read RC audit entries for their partners
create policy "rc audit: staff with access read" on public.finance_audit_log for select to authenticated
  using (table_name like 'rc_%' and (select private.is_staff()) and (select private.rc_can_view(partner_id)));

-- RC accounts: same visibility as the ledger
drop policy if exists "owner or own partner reads" on public.rc_accounts;
create policy "rc accounts: viewers read" on public.rc_accounts for select to authenticated using ((select private.rc_can_view(partner_id)));

-- ---------------------------------------------------------------- figures (exact numeric arithmetic)
create or replace function private.rc_is_reversed(p_entry uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.rc_ledger r where r.parent_id = p_entry and r.kind = 'reversal')
$$;

/** Figures for one account. Pending recoveries never change the available limit. */
create or replace function private.rc_figures(p_account uuid,
  out sanctioned numeric, out utilized_total numeric, out recovered numeric, out pending_recovery numeric,
  out outstanding numeric, out available numeric, out utilization_pct numeric)
language sql stable security definer set search_path = '' as $$
  with e as (
    select l.*, private.rc_is_reversed(l.id) as reversed from public.rc_ledger l where l.account_id = p_account
  ), f as (
    select
      (select a.sanctioned_limit from public.rc_accounts a where a.id = p_account) as s,
      coalesce((select sum(amount) from e where kind = 'utilization' and not reversed), 0) as u,
      coalesce((select sum(amount) from e where kind = 'confirmed_recovery' and not reversed), 0) as r,
      coalesce((select sum(amount) from e p where p.kind = 'pending_recovery' and not p.reversed
                  and not exists (select 1 from public.rc_ledger c where c.parent_id = p.id and c.kind = 'confirmed_recovery')), 0) as pr
  )
  select s, u, r, pr, u - r, s - (u - r), case when s > 0 then round((u - r) / s * 100, 2) end from f
$$;

/** Every RC account the caller may see, with live figures. */
create or replace function public.rc_overview()
returns table (account_id uuid, partner_id uuid, partner_name text, account_name text, account_number_last4 text, branch text, product_category text,
  status text, valid_from date, valid_to date, low_limit_pct numeric, sanctioned numeric, utilized_total numeric, recovered numeric,
  pending_recovery numeric, outstanding numeric, available numeric, utilization_pct numeric, is_low boolean, days_to_expiry integer,
  can_record boolean, can_verify boolean, can_manage_limits boolean)
language sql stable security definer set search_path = '' as $$
  select a.id, a.partner_id, p.display_name, a.account_name, a.account_number_last4, a.branch, a.product_category, a.status, a.valid_from, a.valid_to,
    a.low_limit_pct, f.sanctioned, f.utilized_total, f.recovered, f.pending_recovery, f.outstanding, f.available, f.utilization_pct,
    (f.sanctioned > 0 and f.available < f.sanctioned * a.low_limit_pct / 100),
    case when a.valid_to is not null then a.valid_to - (now() at time zone 'Asia/Kolkata')::date end,
    private.rc_can_record(a.partner_id), private.rc_can_verify(a.partner_id), private.rc_can_manage_limits(a.partner_id)
  from public.rc_accounts a
  join public.finance_partners p on p.id = a.partner_id
  cross join lateral private.rc_figures(a.id) f
  where private.rc_can_view(a.partner_id)
  order by p.display_name, a.account_name
$$;
revoke all on function public.rc_overview() from public, anon;
grant execute on function public.rc_overview() to authenticated;

/** The caller's RC permissions per partner (drives which buttons the screens show; the functions re-check). */
create or replace function public.rc_my_access()
returns table (partner_id uuid, partner_name text, can_view boolean, can_record boolean, can_verify boolean, can_manage_limits boolean)
language sql stable security definer set search_path = '' as $$
  select p.id, p.display_name, private.rc_can_view(p.id), private.rc_can_record(p.id), private.rc_can_verify(p.id), private.rc_can_manage_limits(p.id)
  from public.finance_partners p where private.rc_can_view(p.id) order by p.display_name
$$;
revoke all on function public.rc_my_access() from public, anon;
grant execute on function public.rc_my_access() to authenticated;

-- ---------------------------------------------------------------- notifications
create or replace function private.rc_notify(p_partner uuid, p_audience text, p_title text, p_body text, p_link_tail text default '')
returns void language plpgsql security definer set search_path = '' as $$
declare m record;
begin
  if p_audience in ('all', 'staff', 'owner') then
    perform private.notify('owner', null, p_title, p_body, 'finance', '/app/owner/rc' || p_link_tail);
  end if;
  if p_audience in ('all', 'staff') then
    for m in select distinct a.manager_id from public.rc_access a where a.partner_id = p_partner and a.manager_id is not null loop
      perform private.notify('manager', m.manager_id, p_title, p_body, 'finance', '/app/manager/rc' || p_link_tail);
    end loop;
  end if;
  if p_audience = 'verifiers' then
    perform private.notify('owner', null, p_title, p_body, 'finance', '/app/owner/rc' || p_link_tail);
    for m in select distinct a.manager_id from public.rc_access a where a.partner_id = p_partner and a.manager_id is not null and a.can_verify loop
      perform private.notify('manager', m.manager_id, p_title, p_body, 'finance', '/app/manager/rc' || p_link_tail);
    end loop;
  end if;
  if p_audience in ('all', 'partner') then
    perform private.notify('bank', p_partner, p_title, p_body, 'finance', '/app/bank/rc' || p_link_tail);
  end if;
end $$;

create or replace function private.rc_inr(p numeric) returns text language sql immutable set search_path = '' as $$
  select '₹' || case when p = trunc(p) then to_char(p, 'FM99,99,99,99,99,999') else to_char(p, 'FM99,99,99,99,99,990.00') end
$$;

-- ---------------------------------------------------------------- write functions
/** Create an RC account with its initial sanctioned limit (one atomic step). */
create or replace function public.rc_create_account(p_partner uuid, p_name text, p_limit numeric, p_txn_date date,
  p_last4 text default null, p_branch text default null, p_category text default null, p_valid_from date default null, p_valid_to date default null,
  p_low_pct numeric default 10, p_reference text default null, p_remarks text default null, p_document text default null, p_client_key uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_acc uuid; v_existing uuid;
begin
  if p_client_key is not null then
    select l.account_id into v_existing from public.rc_ledger l where l.client_key = p_client_key;
    if v_existing is not null then return v_existing; end if;
  end if;
  if not private.rc_can_manage_limits(p_partner) then raise exception 'You are not authorised to add RC accounts for this finance partner' using errcode = '42501'; end if;
  if not exists (select 1 from public.finance_partners where id = p_partner) then raise exception 'Unknown finance partner'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'Enter the RC account name'; end if;
  if p_limit is null or p_limit < 0 or p_limit <> round(p_limit, 2) then raise exception 'Enter a valid sanctioned limit (up to 2 decimals)'; end if;
  if p_txn_date is null or p_txn_date > (now() at time zone 'Asia/Kolkata')::date then raise exception 'Enter the sanction date (not in the future)'; end if;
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
end $$;

/**
 * Record one ledger entry. Kinds: utilization, pending_recovery, confirmed_recovery,
 * limit_enhancement, limit_reduction, limit_renewal, reversal.
 *  - p_parent: the pending recovery being confirmed, or the entry being reversed.
 *  - p_exception_reason: owner only — allows a change that would leave the available limit below zero.
 *  - p_client_key: makes a double-submitted form harmless (the second call returns the first entry).
 */
create or replace function public.rc_record(p_account uuid, p_kind text, p_amount numeric, p_txn_date date,
  p_reference text default null, p_customer_ref text default null, p_vehicle_ref text default null, p_remarks text default null,
  p_document text default null, p_parent uuid default null, p_valid_to date default null, p_exception_reason text default null,
  p_client_key uuid default null)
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
  if p_txn_date is null or p_txn_date > v_today then raise exception 'Enter the transaction date (not in the future)'; end if;
  if p_kind <> 'reversal' and p_kind <> 'confirmed_recovery' then
    if v_amount is null or v_amount < 0 or v_amount <> round(v_amount, 2) then raise exception 'Enter a valid amount (up to 2 decimals)'; end if;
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
      if v_amount is null or v_amount <= 0 or v_amount <> round(v_amount, 2) then raise exception 'Enter a valid amount (up to 2 decimals)'; end if;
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
    end if;
    v_label := 'Correction / reversal of ' || par.txn_no;
  end if;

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
  insert into public.rc_ledger (account_id, partner_id, kind, amount, txn_date, reference, customer_ref, vehicle_ref, remarks, document_path, parent_id,
    limit_before, limit_after, valid_to_after, exception_reason, client_key, created_by, created_by_name, verified_by, verified_by_name, verified_at)
  values (p_account, acc.partner_id, p_kind, v_amount, p_txn_date, v_ref, nullif(trim(coalesce(p_customer_ref, '')), ''), nullif(trim(coalesce(p_vehicle_ref, '')), ''),
    v_remarks, nullif(p_document, ''), p_parent,
    case when p_kind in ('limit_enhancement', 'limit_reduction', 'limit_renewal') or (p_kind = 'reversal' and par.kind in ('initial_limit', 'limit_enhancement', 'limit_reduction', 'limit_renewal')) then v_before end,
    case when p_kind in ('limit_enhancement', 'limit_reduction', 'limit_renewal') or (p_kind = 'reversal' and par.kind in ('initial_limit', 'limit_enhancement', 'limit_reduction', 'limit_renewal')) then v_after end,
    case when p_kind = 'limit_renewal' then p_valid_to end,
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
end $$;

/** Non-financial account details (name, branch, category, alert level, dates). Status: owner only. */
create or replace function public.rc_update_account(p_account uuid, p_name text, p_last4 text, p_branch text, p_category text,
  p_valid_from date, p_low_pct numeric, p_status text, p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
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
  update public.rc_accounts set account_name = trim(p_name), account_number_last4 = nullif(p_last4, ''), branch = nullif(trim(coalesce(p_branch, '')), ''),
    product_category = nullif(trim(coalesce(p_category, '')), ''), valid_from = p_valid_from, low_limit_pct = coalesce(p_low_pct, low_limit_pct),
    status = coalesce(p_status, status), notes = case when p_status is distinct from acc.status then trim(p_reason) else notes end
  where id = p_account;
  if p_status is distinct from acc.status then
    perform private.rc_notify(acc.partner_id, 'all', 'RC account ' || p_status || ' · ' || acc.account_name, trim(p_reason), '/' || p_account);
  end if;
end $$;

/** Owner: give a manager or employee access to one finance partner's RC accounts (or change / remove it). */
create or replace function public.rc_set_access(p_partner uuid, p_manager uuid, p_employee uuid, p_grant boolean,
  p_can_record boolean default false, p_can_verify boolean default false, p_can_manage_limits boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_owner() then raise exception 'Only the owner manages RC access' using errcode = '42501'; end if;
  if (p_manager is null) = (p_employee is null) then raise exception 'Choose one manager or one employee'; end if;
  if not exists (select 1 from public.finance_partners where id = p_partner) then raise exception 'Unknown finance partner'; end if;
  if not p_grant then
    delete from public.rc_access where partner_id = p_partner and (manager_id = p_manager or employee_id = p_employee);
    return;
  end if;
  if p_manager is not null then
    insert into public.rc_access (partner_id, manager_id, can_record, can_verify, can_manage_limits, granted_by)
    values (p_partner, p_manager, coalesce(p_can_record, false), coalesce(p_can_verify, false), coalesce(p_can_manage_limits, false), (select auth.uid()))
    on conflict (partner_id, manager_id) do update set can_record = excluded.can_record, can_verify = excluded.can_verify,
      can_manage_limits = excluded.can_manage_limits, granted_by = excluded.granted_by, granted_at = now();
  else
    insert into public.rc_access (partner_id, employee_id, granted_by) values (p_partner, p_employee, (select auth.uid()))
    on conflict (partner_id, employee_id) do nothing;
  end if;
end $$;

/** Daily: RC expiry reminders (30 days, 7 days, expired), each sent once per stage. */
create or replace function private.rc_daily_checks() returns void language plpgsql security definer set search_path = '' as $$
declare a record; v_today date := (now() at time zone 'Asia/Kolkata')::date; v_stage text;
begin
  for a in select * from public.rc_accounts where status <> 'closed' and valid_to is not null loop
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
end $$;

-- function permissions
do $$ declare f text; begin
  foreach f in array array['public.rc_create_account(uuid,text,numeric,date,text,text,text,date,date,numeric,text,text,text,uuid)',
                           'public.rc_record(uuid,text,numeric,date,text,text,text,text,text,uuid,date,text,uuid)',
                           'public.rc_update_account(uuid,text,text,text,text,date,numeric,text,text)',
                           'public.rc_set_access(uuid,uuid,uuid,boolean,boolean,boolean,boolean)'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
revoke all on function private.rc_daily_checks() from public, anon, authenticated;

-- the earlier two-sided drawdown / settlement flow is retired (its tables were empty): read-only from now on
revoke execute on function public.rc_save_account(uuid, uuid, text, text, numeric, date, date, text, text) from public, anon, authenticated;
revoke execute on function public.rc_request_drawdown(uuid, numeric, text, date, uuid, text) from public, anon, authenticated;
revoke execute on function public.rc_decide_drawdown(uuid, boolean, text) from public, anon, authenticated;
revoke execute on function public.rc_request_settlement(uuid, numeric, text) from public, anon, authenticated;
revoke execute on function public.rc_decide_settlement(uuid, boolean, text) from public, anon, authenticated;
revoke execute on function public.rc_summary() from public, anon, authenticated;

-- ---------------------------------------------------------------- supporting documents (private)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('rc-documents', 'rc-documents', false, 10485760, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
-- path: <partner_id>/<account_id>/<file>. Read: owner, managers with access, and that partner's own staff. Upload: people who record.
create policy "rc documents: read" on storage.objects for select to authenticated using (
  bucket_id = 'rc-documents' and (
    (select private.is_owner())
    or ((storage.foldername(name))[1] = (select private.my_partner_id())::text)
    or exists (select 1 from public.rc_access a where a.partner_id::text = (storage.foldername(name))[1] and a.manager_id = (select private.my_manager_id()))));
create policy "rc documents: upload" on storage.objects for insert to authenticated with check (
  bucket_id = 'rc-documents' and (
    (select private.is_owner())
    or exists (select 1 from public.rc_access a where a.partner_id::text = (storage.foldername(name))[1] and a.manager_id = (select private.my_manager_id())
               and (a.can_record or a.can_verify or a.can_manage_limits))));

-- ---------------------------------------------------------------- daily expiry reminders (09:00 IST)
create extension if not exists pg_cron;
select cron.schedule('rc-daily-checks', '30 3 * * *', 'select private.rc_daily_checks()');

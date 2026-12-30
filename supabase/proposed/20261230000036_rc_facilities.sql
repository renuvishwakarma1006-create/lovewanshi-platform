-- =====================================================================
-- APPLIED to production on 30 December 2026. Apply after 20261230000035_delete_enquiries.sql.
--
-- RC limits for several finance partners and several products.
--
--   * Access: the owner and every manager may see, use, confirm and change RC limits of every finance partner. The owner can
--     take single rights away from a manager (rc_access), and can still let an employee look. Finance partner staff see only
--     their own company; they can confirm or dispute a payment, but only the owner or a manager gives the limit free again.
--   * Products: categories and products are lists (rc_categories, rc_products), so new ones need no new code. One RC account
--     covers one category, several (a shared limit, counted once because it is one account) or, when none is chosen, all.
--   * Utilisation: product, invoice, responsible employee; refused when the account is not active, does not cover the
--     product, has not enough limit, or already has that invoice.
--   * The available limit never goes below zero, unless the owner has allowed an overdraft on that account.
--     Available = sanctioned - utilised (net of what was restored) - amount held back.
--   * Settlements (rc_settlements): draft, submitted, under verification, settled / partially settled, disputed, rejected,
--     restored. The figures still come only from the append-only ledger: submitting adds a pending entry, and only a
--     confirmed restoration lowers the utilised amount.
--   * No existing row is changed by this file. The product category of the existing account and the rights of the second
--     manager are set in supabase/one-time/20261230_rc_access_and_category.sql.
--
-- Rollback: supabase/proposed/rollback/20261230000036_rc_facilities.sql
-- =====================================================================
begin;
set local lock_timeout = '5s';

-- ---------------------------------------------------------------- product categories and products
create table public.rc_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 80),
  sort integer not null default 100,
  active boolean not null default true,
  created_by_name text not null default 'System',
  created_at timestamptz not null default now()
);
create unique index rc_categories_name_key on public.rc_categories (lower(name));
create table public.rc_products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.rc_categories (id) on delete restrict,
  name text not null check (char_length(trim(name)) between 2 and 120),
  active boolean not null default true,
  created_by_name text not null default 'System',
  created_at timestamptz not null default now()
);
create unique index rc_products_name_key on public.rc_products (category_id, lower(name));
insert into public.rc_categories (name, sort) values ('Tractors', 1), ('Cars and four-wheelers', 2), ('Harvesters', 3), ('JCB machines', 4), ('Loading vehicles', 5),
  ('Matadors', 6), ('Commercial vehicles', 7), ('Agricultural machinery', 8), ('Spare parts', 9), ('Other products', 10);

-- ---------------------------------------------------------------- who may do what
alter table public.rc_access add column can_view boolean not null default true;
alter table public.rc_access add constraint rc_access_view_first check (can_view or not (can_record or can_verify or can_manage_limits));
comment on table public.rc_access is 'Exceptions: what one manager may not do for one finance partner (no row = everything), and which employees may look.';

/** The right of one manager for one finance partner. Without a row in rc_access a manager may do everything. */
create function private.rc_right(p_partner uuid, p_manager uuid, p_right text) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_partner is not null and exists (select 1 from public.managers m where m.id = p_manager)
    and coalesce((select case p_right when 'view' then a.can_view when 'record' then a.can_record when 'verify' then a.can_verify when 'limits' then a.can_manage_limits else false end
                  from public.rc_access a where a.partner_id = p_partner and a.manager_id = p_manager), true)
$$;
create or replace function private.rc_can_view(p_partner uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.is_owner()
    or p_partner = private.my_partner_id()
    or private.rc_right(p_partner, private.my_manager_id(), 'view')
    or exists (select 1 from public.rc_access a where a.partner_id = p_partner and a.employee_id = private.my_employee_id()), false)
$$;
create or replace function private.rc_can_record(p_partner uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.is_owner() or private.rc_right(p_partner, private.my_manager_id(), 'record'), false)
$$;
create or replace function private.rc_can_verify(p_partner uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.is_owner() or private.rc_right(p_partner, private.my_manager_id(), 'verify'), false)
$$;
create or replace function private.rc_can_manage_limits(p_partner uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.is_owner() or private.rc_right(p_partner, private.my_manager_id(), 'limits'), false)
$$;
/** May the signed-in person add finance partners, categories and products? */
create function private.rc_is_controller() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.is_owner() or (private.my_manager_id() is not null and exists (select 1 from public.finance_partners f where private.rc_right(f.id, private.my_manager_id(), 'limits'))), false)
$$;

alter table public.rc_categories enable row level security;
alter table public.rc_products enable row level security;
create policy "rc categories: staff and finance partners read" on public.rc_categories for select to authenticated using ((select private.is_staff()) or (select private.my_partner_id()) is not null);
create policy "rc products: staff and finance partners read" on public.rc_products for select to authenticated using ((select private.is_staff()) or (select private.my_partner_id()) is not null);

-- ---------------------------------------------------------------- RC accounts: more details
alter table public.rc_accounts
  add column category_ids uuid[] not null default '{}',
  add column product_ids uuid[] not null default '{}',
  add column facility_ref text check (char_length(facility_ref) <= 80),
  add column interest_rate numeric(6,3) check (interest_rate >= 0 and interest_rate <= 100),
  add column repayment_terms text check (char_length(repayment_terms) <= 1000),
  add column overdraft_limit numeric(14,2) not null default 0 check (overdraft_limit >= 0 and overdraft_limit <= 99999999999.99),
  add column held_amount numeric(14,2) not null default 0 check (held_amount >= 0 and held_amount <= 99999999999.99);
comment on column public.rc_accounts.category_ids is 'Product categories this limit may be used for. Empty: all. Several: one shared limit.';
comment on column public.rc_accounts.overdraft_limit is 'How far the available limit may go below zero. Only the owner sets it.';
comment on column public.rc_accounts.held_amount is 'Part of the limit that may not be used now.';

-- notes for the own staff; finance partner staff read rc_accounts, so these are kept apart
create table public.rc_account_notes (
  account_id uuid primary key references public.rc_accounts (id) on delete cascade,
  notes text not null check (char_length(notes) <= 2000),
  updated_by_name text not null, updated_at timestamptz not null default now()
);
create table public.rc_documents (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.rc_accounts (id) on delete restrict,
  partner_id uuid not null references public.finance_partners (id) on delete restrict,
  name text not null check (char_length(trim(name)) between 2 and 160),
  path text not null unique check (char_length(path) <= 400),
  created_by_name text not null, created_at timestamptz not null default now()
);
create index rc_documents_account_idx on public.rc_documents (account_id);
create index rc_documents_partner_idx on public.rc_documents (partner_id);
alter table public.rc_account_notes enable row level security;
alter table public.rc_documents enable row level security;
create policy "rc notes: own staff with access" on public.rc_account_notes for select to authenticated
  using ((select private.is_staff()) and exists (select 1 from public.rc_accounts a where a.id = account_id));
create policy "rc documents list: viewers read" on public.rc_documents for select to authenticated using ((select private.rc_can_view(partner_id)));

create function private.rc_category_names(p_ids uuid[]) returns text
language sql stable security definer set search_path = '' as $$
  select string_agg(c.name, ', ' order by c.sort, c.name) from public.rc_categories c where c.id = any (p_ids)
$$;

-- ---------------------------------------------------------------- the ledger: what was bought
alter table public.rc_ledger
  add column category_id uuid references public.rc_categories (id) on delete restrict,
  add column product_id uuid references public.rc_products (id) on delete restrict,
  add column product_name text check (char_length(product_name) <= 160),
  add column invoice_no text check (char_length(invoice_no) <= 80),
  add column invoice_date date,
  add column employee_id uuid,     -- no foreign key: an entry of the ledger never changes, also when an employee is removed
  add column employee_name text check (char_length(employee_name) <= 200);
create index rc_ledger_category_idx on public.rc_ledger (category_id);
create index rc_ledger_product_idx on public.rc_ledger (product_id);
create index rc_ledger_invoice_idx on public.rc_ledger (account_id, lower(invoice_no)) where invoice_no is not null;
-- a settlement can be restored in parts: rc_record checks the total while it holds the lock on the account
drop index public.rc_ledger_one_confirmation;

/** Figures for one account. A settlement changes the available limit only by the amount that is confirmed as restored. */
create or replace function private.rc_figures(p_account uuid,
  out sanctioned numeric, out utilized_total numeric, out recovered numeric, out pending_recovery numeric,
  out outstanding numeric, out available numeric, out utilization_pct numeric)
language sql stable security definer set search_path = '' as $$
  with e as (
    select l.*, private.rc_is_reversed(l.id) as reversed from public.rc_ledger l where l.account_id = p_account
  ), f as (
    select a.sanctioned_limit as s, a.held_amount as h,
      coalesce((select sum(amount) from e where kind = 'utilization' and not reversed), 0) as u,
      coalesce((select sum(amount) from e where kind = 'confirmed_recovery' and not reversed), 0) as r,
      coalesce((select sum(greatest(p.amount - coalesce((select sum(c.amount) from e c where c.parent_id = p.id and c.kind = 'confirmed_recovery'), 0), 0))
                from e p where p.kind = 'pending_recovery' and not p.reversed), 0) as pr
    from public.rc_accounts a where a.id = p_account
  )
  select s, u, r, pr, u - r, s - (u - r) - h, case when s > 0 then round((u - r) / s * 100, 2) end from f
$$;

-- ---------------------------------------------------------------- settlements
create sequence public.rc_settlement_seq;
create table public.rc_settlements (
  id uuid primary key default gen_random_uuid(),
  settlement_no text not null unique default ('ST-' || lpad(nextval('public.rc_settlement_seq')::text, 5, '0')),
  account_id uuid not null references public.rc_accounts (id) on delete restrict,
  partner_id uuid not null references public.finance_partners (id) on delete restrict,
  amount numeric(14,2) not null check (amount > 0 and amount <= 99999999999.99),
  payment_date date not null,
  reference text check (char_length(reference) <= 120),
  remarks text check (char_length(remarks) <= 1000),
  document_path text check (char_length(document_path) <= 400),
  status text not null default 'draft' check (status in ('draft', 'submitted', 'under_verification', 'partially_settled', 'settled', 'rejected', 'disputed', 'restored')),
  verified_amount numeric(14,2) not null default 0 check (verified_amount >= 0 and verified_amount <= amount),
  restored_amount numeric(14,2) not null default 0 check (restored_amount >= 0 and restored_amount <= verified_amount),
  last_note text check (char_length(last_note) <= 1000),
  entry_id uuid unique references public.rc_ledger (id) on delete restrict,
  client_key uuid unique,
  created_by uuid, created_by_name text not null, created_at timestamptz not null default now(), submitted_at timestamptz,
  verified_by_name text, verified_at timestamptz, restored_by_name text, restored_at timestamptz,
  check ((status = 'draft') = (entry_id is null))
);
create index rc_settlements_account_idx on public.rc_settlements (account_id, created_at desc);
create index rc_settlements_partner_idx on public.rc_settlements (partner_id);
create table public.rc_settlement_events (
  id bigint generated always as identity primary key,
  settlement_id uuid not null references public.rc_settlements (id) on delete restrict,
  partner_id uuid not null references public.finance_partners (id) on delete restrict,
  action text not null, status text not null, amount numeric(14,2), note text,
  actor uuid, actor_name text not null, created_at timestamptz not null default now()
);
create index rc_settlement_events_settlement_idx on public.rc_settlement_events (settlement_id);
create index rc_settlement_events_partner_idx on public.rc_settlement_events (partner_id);
alter table public.rc_settlements enable row level security;
alter table public.rc_settlement_events enable row level security;
create policy "rc settlements: viewers read, drafts only own staff" on public.rc_settlements for select to authenticated
  using ((select private.rc_can_view(partner_id)) and (status <> 'draft' or (select private.is_staff())));
create policy "rc settlement steps: viewers read" on public.rc_settlement_events for select to authenticated using ((select private.rc_can_view(partner_id)));

create function private.rc_settlement_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if current_setting('lw.maintenance', true) = 'on' and session_user <> 'authenticator' then return case when tg_op = 'DELETE' then old else new end; end if;
  if old.status = 'draft' then return case when tg_op = 'DELETE' then old else new end; end if;
  if tg_op = 'DELETE' then raise exception 'A submitted settlement cannot be deleted. Reject it instead.'; end if;
  if (new.account_id, new.partner_id, new.amount, new.payment_date, new.entry_id, new.created_by_name, new.settlement_no) is distinct from
     (old.account_id, old.partner_id, old.amount, old.payment_date, old.entry_id, old.created_by_name, old.settlement_no) or new.reference is distinct from old.reference then
    raise exception 'A submitted settlement cannot be changed. Reject it and enter it again.';
  end if;
  return new;
end $$;
create trigger rc_settlements_guard before update or delete on public.rc_settlements for each row execute function private.rc_settlement_guard();
create trigger rc_settlement_events_no_update before update or delete on public.rc_settlement_events for each row execute function private.rc_ledger_immutable();
-- the finance partner reads the history of its own company, so a draft is not written there
create trigger rc_settlements_audit after insert or update on public.rc_settlements for each row when (new.status <> 'draft') execute function private.finance_audit();
create trigger rc_documents_audit after insert or delete on public.rc_documents for each row execute function private.finance_audit();
create trigger rc_categories_audit after insert or update on public.rc_categories for each row execute function private.finance_audit();
create trigger rc_products_audit after insert or update on public.rc_products for each row execute function private.finance_audit();

/** Every ledger entry about a settlement updates the settlement, whichever way it was recorded. */
create function private.rc_settlement_sync() returns trigger
language plpgsql security definer set search_path = '' as $$
declare s public.rc_settlements%rowtype; p public.rc_ledger%rowtype; v_open uuid := nullif(current_setting('lw.rc_settlement', true), '')::uuid;
  v_entry uuid; v_gone numeric; v_net numeric; v_left numeric; v_status text; v_action text;
begin
  if new.kind = 'pending_recovery' then
    if v_open is not null then
      update public.rc_settlements set entry_id = new.id, status = 'submitted', submitted_at = now() where id = v_open returning * into s;
    else
      insert into public.rc_settlements (account_id, partner_id, amount, payment_date, reference, remarks, document_path, status, entry_id, created_by, created_by_name, submitted_at)
      values (new.account_id, new.partner_id, new.amount, new.txn_date, new.reference, new.remarks, new.document_path, 'submitted', new.id, new.created_by, new.created_by_name, now()) returning * into s;
    end if;
    insert into public.rc_settlement_events (settlement_id, partner_id, action, status, amount, note, actor, actor_name)
    values (s.id, s.partner_id, 'submitted', 'submitted', s.amount, s.remarks, new.created_by, new.created_by_name);
    return null;
  end if;
  if new.parent_id is null then return null; end if;
  if new.kind = 'confirmed_recovery' then v_entry := new.parent_id; v_action := 'restored';
  elsif new.kind = 'reversal' then
    select * into p from public.rc_ledger where id = new.parent_id;
    if p.kind = 'pending_recovery' then v_entry := p.id; v_action := 'rejected';
    elsif p.kind = 'confirmed_recovery' then v_entry := p.parent_id; v_action := 'restoration corrected'; end if;
  end if;
  if v_entry is null then return null; end if;
  select * into s from public.rc_settlements where entry_id = v_entry for update;
  if not found then return null; end if;
  select coalesce(sum(c.amount), 0), coalesce(sum(c.amount) filter (where not private.rc_is_reversed(c.id)), 0) into v_gone, v_net
    from public.rc_ledger c where c.parent_id = v_entry and c.kind = 'confirmed_recovery';
  v_left := case when private.rc_is_reversed(v_entry) then 0 else s.amount - v_gone end;
  v_status := case when v_left = 0 then case when v_net > 0 then 'restored' else 'rejected' end
                   when greatest(s.verified_amount, v_net) >= s.amount then 'settled' else 'partially_settled' end;
  update public.rc_settlements set restored_amount = v_net, verified_amount = greatest(verified_amount, v_net), status = v_status, last_note = coalesce(new.remarks, last_note),
    restored_by_name = case when v_action = 'restored' then new.created_by_name else restored_by_name end, restored_at = case when v_action = 'restored' then now() else restored_at end,
    verified_by_name = coalesce(verified_by_name, case when v_action = 'restored' then new.created_by_name end), verified_at = coalesce(verified_at, case when v_action = 'restored' then now() end)
  where id = s.id;
  insert into public.rc_settlement_events (settlement_id, partner_id, action, status, amount, note, actor, actor_name)
  values (s.id, s.partner_id, v_action, v_status, new.amount, new.remarks, new.created_by, new.created_by_name);
  return null;
end $$;
create trigger rc_ledger_settlement after insert on public.rc_ledger for each row
  when (new.kind in ('pending_recovery', 'confirmed_recovery', 'reversal')) execute function private.rc_settlement_sync();
-- recoveries that are waiting today, if there are any, become submitted settlements
insert into public.rc_settlements (account_id, partner_id, amount, payment_date, reference, remarks, document_path, status, verified_amount, restored_amount, entry_id, created_by, created_by_name, created_at, submitted_at)
select l.account_id, l.partner_id, l.amount, l.txn_date, l.reference, l.remarks, l.document_path,
  case when private.rc_is_reversed(l.id) then 'rejected' when c.id is null then 'submitted' when private.rc_is_reversed(c.id) then 'rejected' else 'restored' end,
  case when c.id is not null and not private.rc_is_reversed(c.id) then l.amount else 0 end, case when c.id is not null and not private.rc_is_reversed(c.id) then l.amount else 0 end,
  l.id, l.created_by, l.created_by_name, l.created_at, l.created_at
from public.rc_ledger l left join public.rc_ledger c on c.parent_id = l.id and c.kind = 'confirmed_recovery' where l.kind = 'pending_recovery' order by l.seq;

-- ---------------------------------------------------------------- messages: every manager who may see the account
create or replace function private.rc_notify(p_partner uuid, p_audience text, p_title text, p_body text, p_link_tail text default '')
returns void language plpgsql security definer set search_path = '' as $$
declare m record;
begin
  if p_audience in ('all', 'staff', 'owner', 'verifiers') then
    perform private.notify('owner', null, p_title, p_body, 'finance', '/app/owner/rc' || p_link_tail);
  end if;
  if p_audience in ('all', 'staff', 'verifiers') then
    for m in select distinct x.manager_id from public.profiles x where x.role = 'manager' and x.is_active and x.manager_id is not null
               and private.rc_right(p_partner, x.manager_id, case when p_audience = 'verifiers' then 'verify' else 'view' end) loop
      perform private.notify('manager', m.manager_id, p_title, p_body, 'finance', '/app/manager/rc' || p_link_tail);
    end loop;
  end if;
  if p_audience in ('all', 'partner') then
    perform private.notify('bank', p_partner, p_title, p_body, 'finance', '/app/bank/rc' || p_link_tail);
  end if;
end $$;
/** The managers who get the RC emails of one finance partner. */
create or replace function private.au_rc_managers(p_partner uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(private.au_manager(m.manager_id) || jsonb_build_object('can_verify', private.rc_right(p_partner, m.manager_id, 'verify'), 'can_manage_limits', private.rc_right(p_partner, m.manager_id, 'limits'))), '[]'::jsonb)
  from (select distinct x.manager_id from public.profiles x where x.role = 'manager' and x.is_active and x.manager_id is not null) m where private.rc_right(p_partner, m.manager_id, 'view')
$$;

-- ---------------------------------------------------------------- recording
drop function public.rc_record(uuid, text, numeric, date, text, text, text, text, text, uuid, date, text, uuid);
/**
 * Records one ledger entry. Kinds: utilization, pending_recovery (a submitted settlement), confirmed_recovery (the restored amount),
 * limit_enhancement, limit_reduction, limit_renewal, reversal.
 *  - p_parent: the settlement entry being restored, or the entry being corrected.
 *  - p_exception_reason: owner only, for an account that is suspended, expired or has not started. It never allows going over the limit.
 *  - p_client_key: makes a double-submitted form harmless (the second call returns the first entry).
 */
create function public.rc_record(p_account uuid, p_kind text, p_amount numeric, p_txn_date date,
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
begin
  if p_client_key is not null then
    select id into v_existing from public.rc_ledger where client_key = p_client_key;
    if v_existing is not null then return v_existing; end if;
  end if;

  -- one writer at a time per account
  select * into acc from public.rc_accounts where id = p_account for update;
  if not found or not private.rc_can_view(acc.partner_id) then raise exception 'RC account not found' using errcode = '42501'; end if;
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
    if not private.rc_date_ok(p_invoice_date) or p_invoice_date > v_today then raise exception 'Enter the invoice date (not in the future)'; end if;
    if v_invoice is not null then
      select l.txn_no into v_twin from public.rc_ledger l where l.account_id = p_account and l.kind = 'utilization' and lower(l.invoice_no) = lower(v_invoice) and not private.rc_is_reversed(l.id) limit 1;
      if v_twin is not null then raise exception 'Invoice % is already recorded in this account (%)', v_invoice, v_twin; end if;
    end if;
    if p_employee is not null then
      select e.name || ' · ' || e.code into v_employee from public.employees e where e.id = p_employee;
      if v_employee is null then raise exception 'Choose the responsible employee from the list'; end if;
    end if;
    v_new_outstanding := f.outstanding + v_amount;
    v_label := 'New utilisation';

  elsif p_kind = 'pending_recovery' then
    if v_amount > f.outstanding - f.pending_recovery then
      raise exception 'This is more than the amount still to be settled (%)', private.rc_inr(greatest(f.outstanding - f.pending_recovery, 0));
    end if;
    v_label := 'Settlement to confirm'; v_aud := 'verifiers';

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
        raise exception 'This is more than the amount still to be settled (%)', private.rc_inr(greatest(f.outstanding - f.pending_recovery, 0));
      end if;
    end if;
    v_new_outstanding := f.outstanding - v_amount;
    v_verified := true;
    v_label := 'Settlement restored';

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
      raise exception 'Not enough RC limit. Available: %. This entry: %. Short by %.', private.rc_inr(greatest(f.available, 0) + acc.overdraft_limit), private.rc_inr(v_amount), private.rc_inr(-acc.overdraft_limit - v_new_available);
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
  if v_new_sanctioned > 0 and v_new_available < v_new_sanctioned * acc.low_limit_pct / 100
     and not (f.sanctioned > 0 and f.available < f.sanctioned * acc.low_limit_pct / 100) then
    perform private.rc_notify(acc.partner_id, 'all', 'Low RC limit · ' || acc.account_name,
      'Only ' || private.rc_inr(v_new_available) || ' available of ' || private.rc_inr(v_new_sanctioned), '/' || p_account);
  end if;
  return v_id;
end $$;

-- ---------------------------------------------------------------- lists: finance partners, categories, products
/** A new finance partner for an RC account. It starts hidden and unverified, so nothing appears on the website. */
create function public.rc_add_partner(p_name text, p_legal_name text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_name text := regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g'); v_slug text; v_id uuid;
begin
  if not private.rc_is_controller() then raise exception 'Only the owner or a manager can add a finance partner' using errcode = '42501'; end if;
  if char_length(v_name) not between 2 and 80 then raise exception 'Enter the name of the bank or finance company'; end if;
  if exists (select 1 from public.finance_partners f where lower(f.display_name) = lower(v_name) or lower(f.legal_name) = lower(v_name)) then raise exception '% is already in the list', v_name; end if;
  v_slug := trim(both '-' from regexp_replace(lower(v_name), '[^a-z0-9]+', '-', 'g'));
  if v_slug = '' or exists (select 1 from public.finance_partners f where f.slug = v_slug) then v_slug := trim(both '-' from v_slug || '-' || left(gen_random_uuid()::text, 6)); end if;
  insert into public.finance_partners (display_name, legal_name, slug, public_visibility, sort)
  values (v_name, coalesce(nullif(trim(p_legal_name), ''), v_name), v_slug, false, (select coalesce(max(f.sort), 0) + 1 from public.finance_partners f)) returning id into v_id;
  return v_id;
end $$;
create function public.rc_save_category(p_id uuid, p_name text, p_active boolean default true) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_name text := regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g');
begin
  if not private.rc_is_controller() then raise exception 'Only the owner or a manager can change the product lists' using errcode = '42501'; end if;
  if char_length(v_name) not between 2 and 80 then raise exception 'Enter the name of the category'; end if;
  if exists (select 1 from public.rc_categories c where lower(c.name) = lower(v_name) and c.id is distinct from p_id) then raise exception '% is already in the list', v_name; end if;
  if p_id is null then insert into public.rc_categories (name, created_by_name) values (v_name, private.actor_name()) returning id into v_id;
  else update public.rc_categories set name = v_name, active = coalesce(p_active, active) where id = p_id returning id into v_id; end if;
  if v_id is null then raise exception 'Category not found'; end if;
  return v_id;
end $$;
create function public.rc_save_product(p_id uuid, p_category uuid, p_name text, p_active boolean default true) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_name text := regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g');
begin
  if not private.rc_is_controller() then raise exception 'Only the owner or a manager can change the product lists' using errcode = '42501'; end if;
  if char_length(v_name) not between 2 and 120 then raise exception 'Enter the name of the product'; end if;
  if not exists (select 1 from public.rc_categories c where c.id = p_category) then raise exception 'Choose the product category'; end if;
  if exists (select 1 from public.rc_products x where x.category_id = p_category and lower(x.name) = lower(v_name) and x.id is distinct from p_id) then raise exception '% is already in the list', v_name; end if;
  if p_id is null then insert into public.rc_products (category_id, name, created_by_name) values (p_category, v_name, private.actor_name()) returning id into v_id;
  else update public.rc_products set name = v_name, active = coalesce(p_active, active) where id = p_id and category_id = p_category returning id into v_id; end if;
  if v_id is null then raise exception 'Product not found'; end if;
  return v_id;
end $$;

/** Checks the chosen categories and products and returns them without doubles; a product brings its category along. */
create function private.rc_clean_products(p_categories uuid[], p_products uuid[], out categories uuid[], out products uuid[])
language plpgsql stable security definer set search_path = '' as $$
begin
  select coalesce(array_agg(distinct x.id), '{}') into products from public.rc_products x where x.id = any (coalesce(p_products, '{}'));
  if cardinality(products) <> (select count(distinct u) from unnest(coalesce(p_products, '{}')) u) then raise exception 'Choose the products from the list'; end if;
  select coalesce(array_agg(distinct c.id), '{}') into categories from public.rc_categories c where c.id = any (coalesce(p_categories, '{}'));
  if cardinality(categories) <> (select count(distinct u) from unnest(coalesce(p_categories, '{}')) u) then raise exception 'Choose the product categories from the list'; end if;
  if cardinality(products) > 0 then
    select array_agg(distinct u) into categories from (select unnest(categories) union select x.category_id from public.rc_products x where x.id = any (products)) z (u);
  end if;
end $$;

-- ---------------------------------------------------------------- adding and changing an RC account
drop function public.rc_create_account(uuid, text, numeric, date, text, text, text, date, date, numeric, text, text, text, uuid);
/** A new RC account with its first sanctioned limit; what is available then is the whole limit. */
create function public.rc_create_account(p_partner uuid, p_name text, p_limit numeric, p_txn_date date,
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
  if nullif(trim(p_facility_ref), '') is not null and exists (select 1 from public.rc_accounts a where a.partner_id = p_partner and lower(a.facility_ref) = lower(trim(p_facility_ref)) and a.status <> 'closed') then
    raise exception 'Reference % is already used for another RC account of this finance partner', trim(p_facility_ref);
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
  perform private.rc_notify(p_partner, 'all', 'RC account added', trim(p_name) || ' · sanctioned ' || private.rc_inr(p_limit), '/' || v_acc);
  return v_acc;
end $$;

/** Everything that can be edited on an RC account, saved together. The sanctioned limit and the expiry date change only through limit entries. */
create function public.rc_save_details(p_account uuid, p_name text, p_last4 text, p_branch text, p_valid_from date, p_low_pct numeric, p_status text, p_reason text,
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
  if nullif(trim(p_facility_ref), '') is not null and exists (select 1 from public.rc_accounts a where a.id <> acc.id and a.partner_id = acc.partner_id and lower(a.facility_ref) = lower(trim(p_facility_ref)) and a.status <> 'closed') then
    raise exception 'Reference % is already used for another RC account of this finance partner', trim(p_facility_ref);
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

create function public.rc_add_document(p_account uuid, p_name text, p_path text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare acc public.rc_accounts%rowtype; v_id uuid;
begin
  select * into acc from public.rc_accounts where id = p_account;
  if not found or not (private.rc_can_record(acc.partner_id) or private.rc_can_manage_limits(acc.partner_id)) then raise exception 'You are not authorised to add documents to this RC account' using errcode = '42501'; end if;
  if char_length(trim(coalesce(p_name, ''))) not between 2 and 160 then raise exception 'Enter a name for the document'; end if;
  if p_path is null or p_path not like acc.partner_id::text || '/' || p_account::text || '/%' then raise exception 'The supporting document belongs to another RC account'; end if;
  insert into public.rc_documents (account_id, partner_id, name, path, created_by_name) values (p_account, acc.partner_id, trim(p_name), p_path, private.actor_name()) returning id into v_id;
  return v_id;
end $$;

/** Owner: change what a manager may do for one finance partner, or let an employee look. Taking a manager's access away keeps a row that says so. */
create or replace function public.rc_set_access(p_partner uuid, p_manager uuid, p_employee uuid, p_grant boolean,
  p_can_record boolean default false, p_can_verify boolean default false, p_can_manage_limits boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_owner() then raise exception 'Only the owner manages RC access' using errcode = '42501'; end if;
  if (p_manager is null) = (p_employee is null) then raise exception 'Choose one manager or one employee'; end if;
  if not exists (select 1 from public.finance_partners where id = p_partner) then raise exception 'Unknown finance partner'; end if;
  if p_manager is not null then
    insert into public.rc_access (partner_id, manager_id, can_view, can_record, can_verify, can_manage_limits, granted_by)
    values (p_partner, p_manager, coalesce(p_grant, false), coalesce(p_grant and p_can_record, false), coalesce(p_grant and p_can_verify, false), coalesce(p_grant and p_can_manage_limits, false), (select auth.uid()))
    on conflict (partner_id, manager_id) do update set can_view = excluded.can_view, can_record = excluded.can_record, can_verify = excluded.can_verify,
      can_manage_limits = excluded.can_manage_limits, granted_by = excluded.granted_by, granted_at = now();
  elsif p_grant then
    insert into public.rc_access (partner_id, employee_id, granted_by) values (p_partner, p_employee, (select auth.uid()))
    on conflict (partner_id, employee_id) do nothing;
  else
    delete from public.rc_access where partner_id = p_partner and employee_id = p_employee;
  end if;
end $$;

-- ---------------------------------------------------------------- settlements: write functions
/** Saves a draft, or saves and submits it. Only submitting touches the figures: the amount is then pending, the available limit stays as it is. */
create function public.rc_save_settlement(p_id uuid, p_account uuid, p_amount numeric, p_payment_date date, p_reference text, p_remarks text, p_document text, p_submit boolean, p_client_key uuid default null)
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
  if p_payment_date is null or not private.rc_date_ok(p_payment_date) or p_payment_date > (now() at time zone 'Asia/Kolkata')::date then raise exception 'Enter the payment date (not in the future)'; end if;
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
    if v_id is null then raise exception 'This settlement is already submitted'; end if;
  end if;
  if p_submit then
    if v_ref is null then raise exception 'Enter the UTR or reference number of the payment'; end if;
    select s.settlement_no into v_twin from public.rc_settlements s where s.partner_id = acc.partner_id and s.id <> v_id and lower(s.reference) = lower(v_ref) and s.status not in ('draft', 'rejected') limit 1;
    if v_twin is not null then raise exception 'Reference % is already used for settlement %', v_ref, v_twin; end if;
    perform set_config('lw.rc_settlement', v_id::text, true);
    perform public.rc_record(p_account, 'pending_recovery', p_amount, p_payment_date, v_ref, null, null, p_remarks, (select s.document_path from public.rc_settlements s where s.id = v_id));
    perform set_config('lw.rc_settlement', '', true);
  end if;
  return v_id;
end $$;

create function public.rc_discard_settlement(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.rc_settlements%rowtype;
begin
  select * into s from public.rc_settlements where id = p_id for update;
  if not found or not private.rc_can_record(s.partner_id) then raise exception 'Settlement not found' using errcode = '42501'; end if;
  if s.status <> 'draft' then raise exception 'A submitted settlement cannot be deleted. Reject it instead.'; end if;
  delete from public.rc_settlements where id = p_id;
end $$;

/**
 * The next step of a settlement:
 *   start            somebody is checking the payment                       finance partner staff, owner, managers
 *   confirm          this much has arrived (all or a part)                  finance partner staff, owner, managers
 *   dispute          something is wrong, with the reason                    finance partner staff, owner, managers
 *   restore          this much of the confirmed amount is available again   owner, managers
 *   confirm_restore  both steps at once                                     owner, managers
 *   reject           the rest is closed without restoring, with the reason  owner, managers
 * A manager cannot confirm or restore a settlement that the same manager recorded.
 */
create function public.rc_settlement_step(p_id uuid, p_action text, p_amount numeric default null, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.rc_settlements%rowtype; acc public.rc_accounts%rowtype; v_account uuid; v_note text := nullif(trim(coalesce(p_note, '')), ''); v_amount numeric; v_status text;
  v_partner boolean; v_verify boolean; v_today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  select x.account_id into v_account from public.rc_settlements x where x.id = p_id;
  select * into acc from public.rc_accounts where id = v_account for update; -- the account first, like every other entry
  select * into s from public.rc_settlements where id = p_id for update;
  if s.id is null or not private.rc_can_view(s.partner_id) then raise exception 'Settlement not found' using errcode = '42501'; end if;
  v_partner := s.partner_id is not distinct from private.my_partner_id(); v_verify := private.rc_can_verify(s.partner_id);
  if p_action not in ('start', 'confirm', 'dispute', 'restore', 'confirm_restore', 'reject') then raise exception 'Unknown step'; end if;
  if not (v_verify or (v_partner and p_action in ('start', 'confirm', 'dispute')) or (p_action = 'dispute' and private.rc_can_record(s.partner_id))) then
    raise exception 'You are not authorised to do this' using errcode = '42501';
  end if;
  if s.status = 'draft' then raise exception 'Submit the settlement first'; end if;
  if s.status in ('rejected', 'restored') then raise exception 'This settlement is finished'; end if;
  if acc.status = 'closed' then raise exception 'This RC account is closed'; end if;
  if p_action in ('dispute', 'reject') and v_note is null then raise exception 'Enter the reason'; end if;
  if char_length(v_note) > 1000 then raise exception 'The note is too long'; end if;
  if p_action in ('confirm', 'restore', 'confirm_restore') and s.created_by = (select auth.uid()) and not private.is_owner() then
    raise exception 'Another authorised person must confirm a settlement you recorded';
  end if;
  if p_amount is not null and (not private.rc_amount_ok(p_amount) or p_amount = 0) then raise exception 'Enter a valid amount (up to 2 decimals)'; end if;

  if p_action = 'start' then v_status := 'under_verification';
  elsif p_action = 'dispute' then v_status := 'disputed';
  elsif p_action in ('confirm', 'confirm_restore') then
    v_amount := coalesce(p_amount, s.amount);
    if v_amount > s.amount then raise exception 'This is more than the settlement (%)', private.rc_inr(s.amount); end if;
    if v_amount < s.restored_amount then raise exception '% is already restored', private.rc_inr(s.restored_amount); end if;
    v_status := case when v_amount = s.amount then 'settled' else 'partially_settled' end;
  end if;
  if v_status is not null then
    update public.rc_settlements set status = v_status, last_note = coalesce(v_note, last_note), verified_amount = coalesce(v_amount, verified_amount),
      verified_by_name = case when v_amount is not null then private.actor_name() else verified_by_name end, verified_at = case when v_amount is not null then now() else verified_at end
    where id = p_id returning * into s;
    insert into public.rc_settlement_events (settlement_id, partner_id, action, status, amount, note, actor, actor_name)
    values (s.id, s.partner_id, case p_action when 'start' then 'checking' when 'dispute' then 'disputed' else 'payment confirmed' end, v_status, v_amount, v_note, (select auth.uid()), private.actor_name());
    if p_action = 'confirm' then
      perform private.rc_notify(s.partner_id, 'verifiers', 'Payment confirmed · ' || s.settlement_no, private.rc_inr(v_amount) || ' of ' || private.rc_inr(s.amount) || ' · ' || acc.account_name || ' · the limit can be restored', '/' || acc.id);
    elsif p_action = 'dispute' then
      perform private.rc_notify(s.partner_id, 'all', 'Settlement disputed · ' || s.settlement_no, private.rc_inr(s.amount) || ' · ' || acc.account_name || ' · ' || v_note, '/' || acc.id);
    end if;
  end if;
  if p_action in ('restore', 'confirm_restore') then
    v_amount := case when p_action = 'restore' then coalesce(p_amount, s.verified_amount - s.restored_amount) else s.verified_amount - s.restored_amount end;
    if s.status not in ('settled', 'partially_settled') or s.verified_amount - s.restored_amount <= 0 then raise exception 'Confirm the payment first'; end if;
    if v_amount > s.verified_amount - s.restored_amount then raise exception 'Only % is confirmed and not restored yet', private.rc_inr(s.verified_amount - s.restored_amount); end if;
    perform public.rc_record(s.account_id, 'confirmed_recovery', v_amount, v_today, s.reference, null, null, v_note, null, s.entry_id);
  elsif p_action = 'reject' then
    perform public.rc_record(s.account_id, 'reversal', null, v_today, null, null, null, v_note, null, s.entry_id);
  end if;
end $$;

-- ---------------------------------------------------------------- the list for the screens
drop function public.rc_overview();
/** Every RC account the caller may see, with live figures. A shared limit is one row, so totals never count it twice. */
create function public.rc_overview()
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
  where private.rc_can_view(a.partner_id)
  order by p.display_name, a.account_name
$$;

-- ---------------------------------------------------------------- files
/** May the signed-in person read (or add) this file of the private rc-documents store? The first folder is the finance partner. */
create function private.rc_file_ok(p_path text, p_write boolean) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.is_owner() or exists (select 1 from public.finance_partners p where p.id::text = split_part(p_path, '/', 1)
    and case when p_write then private.rc_can_record(p.id) or private.rc_can_verify(p.id) or private.rc_can_manage_limits(p.id)
             else p.id = private.my_partner_id() or private.rc_right(p.id, private.my_manager_id(), 'view') end), false)
$$;
drop policy "rc documents: read" on storage.objects;
create policy "rc documents: read" on storage.objects for select to authenticated using (bucket_id = 'rc-documents' and (select private.rc_file_ok(name, false)));
drop policy "rc documents: upload" on storage.objects;
create policy "rc documents: upload" on storage.objects for insert to authenticated with check (bucket_id = 'rc-documents' and (select private.rc_file_ok(name, true)));

-- ---------------------------------------------------------------- table and function rights
do $$ declare t text; f text; begin
  foreach t in array array['rc_categories', 'rc_products', 'rc_account_notes', 'rc_documents', 'rc_settlements', 'rc_settlement_events'] loop
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
  revoke all on sequence public.rc_settlement_seq from public, anon, authenticated;
  revoke all on sequence public.rc_settlement_events_id_seq from public, anon, authenticated;
  foreach f in array array['public.rc_record(uuid,text,numeric,date,text,text,text,text,text,uuid,date,text,uuid,uuid,uuid,text,text,date,uuid)',
      'public.rc_create_account(uuid,text,numeric,date,text,text,text,date,date,numeric,text,text,text,uuid,text,uuid[],uuid[],numeric,text,text)',
      'public.rc_save_details(uuid,text,text,text,date,numeric,text,text,text,uuid[],uuid[],numeric,text,text,numeric,numeric,date)',
      'public.rc_add_partner(text,text)', 'public.rc_save_category(uuid,text,boolean)', 'public.rc_save_product(uuid,uuid,text,boolean)', 'public.rc_add_document(uuid,text,text)',
      'public.rc_save_settlement(uuid,uuid,numeric,date,text,text,text,boolean,uuid)', 'public.rc_discard_settlement(uuid)', 'public.rc_settlement_step(uuid,text,numeric,text)', 'public.rc_overview()'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
  foreach f in array array['private.rc_settlement_guard()', 'private.rc_settlement_sync()', 'private.rc_clean_products(uuid[],uuid[])', 'private.rc_category_names(uuid[])', 'private.rc_right(uuid,uuid,text)', 'private.rc_is_controller()', 'private.rc_file_ok(text,boolean)'] loop
    execute format('revoke all on function %s from public, anon', f);
  end loop;
  grant execute on function private.rc_right(uuid,uuid,text), private.rc_is_controller(), private.rc_file_ok(text,boolean) to authenticated, service_role;
end $$;
commit;

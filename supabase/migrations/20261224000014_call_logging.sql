-- Employee call logging. Every call an employee makes is recorded with its outcome;
-- the existing daily activity and monthly metrics (shown on the owner, manager and
-- employee dashboards) are updated from it, and the call appears in the customer's history.
-- can_see_customer() returned NULL (not false) when none of its conditions matched. Row-level
-- security treats NULL as "no", so policies were never affected, but an `if not …` check in
-- a function would let NULL through. It now always returns true or false.
create or replace function private.can_see_customer(cid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(
       private.is_owner()
    or cid = private.my_customer_id()
    or exists (select 1 from public.customers c where c.id = cid and private.can_see_employee(c.employee_id))
    or exists (select 1 from public.finance_applications f where f.customer_id = cid and f.bank_id = private.my_bank_id()),
    false)
$$;

create table public.call_logs (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  enquiry_id uuid references public.enquiries(id) on delete set null,
  outcome text not null check (outcome in ('connected', 'not_answered', 'busy', 'switched_off', 'wrong_number')),
  note text check (note is null or length(note) <= 1000),
  logged_by uuid references auth.users(id) on delete set null,
  called_at timestamptz not null default now()
);
create index call_logs_employee_idx on public.call_logs (employee_id, called_at desc);
create index call_logs_customer_idx on public.call_logs (customer_id, called_at desc);
create index call_logs_enquiry_idx on public.call_logs (enquiry_id);
create index call_logs_logged_by_idx on public.call_logs (logged_by);
alter table public.call_logs enable row level security;
-- read in the same scope as the employee's other work; writes only through log_call()
create policy "calls visible by scope" on public.call_logs for select to authenticated using ((select private.can_see_employee(employee_id)));

create or replace function public.log_call(p_customer uuid, p_outcome text, p_note text default null, p_enquiry uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_emp uuid;
  v_id uuid;
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_ok boolean := p_outcome = 'connected';
  v_note text := nullif(trim(coalesce(p_note, '')), '');
  v_label text;
begin
  if not private.is_staff() then raise exception 'Only staff can log calls'; end if;
  if p_outcome not in ('connected', 'not_answered', 'busy', 'switched_off', 'wrong_number') then raise exception 'Choose the call outcome'; end if;
  if not coalesce(private.can_see_customer(p_customer), false) then raise exception 'This customer is not assigned to you'; end if;
  -- an employee logs their own calls; the owner or a manager logs on behalf of the assigned employee
  v_emp := coalesce(private.my_employee_id(), (select c.employee_id from public.customers c where c.id = p_customer));
  if v_emp is null then raise exception 'Assign this customer to an employee first'; end if;
  if p_enquiry is not null and not exists (select 1 from public.enquiries e where e.id = p_enquiry and e.customer_id = p_customer) then
    raise exception 'That enquiry belongs to another customer';
  end if;

  insert into public.call_logs (employee_id, customer_id, enquiry_id, outcome, note, logged_by)
  values (v_emp, p_customer, p_enquiry, p_outcome, v_note, (select auth.uid())) returning id into v_id;

  insert into public.employee_daily_activity (employee_id, day, calls, connected)
  values (v_emp, v_today, 1, case when v_ok then 1 else 0 end)
  on conflict (employee_id, day) do update set calls = public.employee_daily_activity.calls + 1,
    connected = public.employee_daily_activity.connected + excluded.connected;

  insert into public.employee_monthly_metrics (employee_id, month, total_calls, successful_calls, unanswered_calls)
  values (v_emp, date_trunc('month', v_today)::date, 1, case when v_ok then 1 else 0 end, case when v_ok then 0 else 1 end)
  on conflict (employee_id, month) do update set total_calls = public.employee_monthly_metrics.total_calls + 1,
    successful_calls = public.employee_monthly_metrics.successful_calls + excluded.successful_calls,
    unanswered_calls = public.employee_monthly_metrics.unanswered_calls + excluded.unanswered_calls;

  v_label := case p_outcome when 'connected' then 'Call connected' when 'not_answered' then 'Call not answered' when 'busy' then 'Line busy'
                            when 'switched_off' then 'Phone switched off' else 'Wrong number' end;
  insert into public.interactions (customer_id, type, text, by_name)
  values (p_customer, 'call', v_label || coalesce(' — ' || v_note, ''), private.actor_name());
  return v_id;
end $$;
revoke all on function public.log_call(uuid, text, text, uuid) from public, anon;
grant execute on function public.log_call(uuid, text, text, uuid) to authenticated;

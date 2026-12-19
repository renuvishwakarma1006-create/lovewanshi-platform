-- A bank partner needs the applicant's name and phone, and the dealer executive's name,
-- for the applications assigned to that bank — nothing more.
create or replace function private.can_see_customer(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_owner()
      or cid = private.my_customer_id()
      or exists (select 1 from public.customers c where c.id = cid and private.can_see_employee(c.employee_id))
      or exists (select 1 from public.finance_applications f where f.customer_id = cid and f.bank_id = private.my_bank_id())
$$;

drop policy "employees visible by scope" on public.employees;
create policy "employees visible by scope" on public.employees for select to authenticated using (
  (select private.can_see_employee(id))
  or id = (select c.employee_id from public.customers c where c.id = (select private.my_customer_id()))
  or exists (select 1 from public.finance_applications f where f.employee_id = employees.id and f.bank_id = (select private.my_bank_id()))
);

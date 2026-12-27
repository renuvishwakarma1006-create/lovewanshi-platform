-- Invented test people (test IDs -901, -902; addresses that cannot receive mail). LOCAL tests only.
-- Accounts c0…1 owner, 2 and 3 managers, 4 and 5 employees (teams 1 and 2), 6 and 7 finance partners (companies 1 and 2), 8 and 9 customers.
insert into public.managers (id, name, phone, location, code) values
  ('a0000000-0000-0000-0000-000000000001', 'M One', '', 'X', 'MGR-901'), ('a0000000-0000-0000-0000-000000000002', 'M Two', '', 'X', 'MGR-902');
insert into public.employees (id, code, manager_id, name, phone, location, status) values
  ('b0000000-0000-0000-0000-000000000001', 'EMP-901', 'a0000000-0000-0000-0000-000000000001', 'E One', '', 'X', 'active'),
  ('b0000000-0000-0000-0000-000000000002', 'EMP-902', 'a0000000-0000-0000-0000-000000000002', 'E Two', '', 'Y', 'active');
insert into auth.users (id, email, email_confirmed_at) select ('c0000000-0000-0000-0000-00000000000' || n)::uuid, 'u' || n || '@test.invalid', now() from generate_series(1, 9) n;
select set_config('lw.system', 'on', false);
update public.profiles set role = 'owner', staff_code = 'OWN-901', full_name = 'Owner Test' where id::text like '%1';
update public.profiles set role = 'manager', manager_id = 'a0000000-0000-0000-0000-000000000001', staff_code = 'MGR-901' where id::text like '%2';
update public.profiles set role = 'manager', manager_id = 'a0000000-0000-0000-0000-000000000002', staff_code = 'MGR-902' where id::text like '%3';
update public.profiles set role = 'employee', employee_id = 'b0000000-0000-0000-0000-000000000001', staff_code = 'EMP-901' where id::text like '%4';
update public.profiles set role = 'employee', employee_id = 'b0000000-0000-0000-0000-000000000002', staff_code = 'EMP-902' where id::text like '%5';
insert into public.finance_partner_members (partner_id, profile_id, member_role, active)
  select (select id from public.finance_partners order by sort limit 1), 'c0000000-0000-0000-0000-000000000006'::uuid, 'partner_admin', true union all
  select (select id from public.finance_partners order by sort offset 1 limit 1), 'c0000000-0000-0000-0000-000000000007', 'partner_staff', true;
update public.profiles p set role = 'bank', bank_id = m.partner_id from public.finance_partner_members m where m.profile_id = p.id;
-- two older staff records with requests; account 8 was linked to the first one in the old way
insert into public.customers (id, name, phone, email, employee_id) values
  ('d0000000-0000-0000-0000-000000000001', 'Cust A', '9000000001', null, 'b0000000-0000-0000-0000-000000000001'),
  ('d0000000-0000-0000-0000-000000000002', 'Cust B', '9000000002', null, 'b0000000-0000-0000-0000-000000000002');
update public.profiles set customer_id = 'd0000000-0000-0000-0000-000000000001', full_name = 'Account Eight' where id::text like '%8';
update public.profiles set full_name = 'Account Nine' where id::text like '%9';
select set_config('lw.system', '', false);
insert into public.enquiries (customer_id, category, type, source, employee_id, location, message)
  select c.id, 'tractor', 'purchase', 'website', c.employee_id, 'X', 'Older request of ' || c.name from public.customers c;
insert into public.finance_enquiries (customer_id, employee_id, name, phone, city, state, vehicle_category, vehicle_condition, vehicle_description, vehicle_price, loan_amount, recommend_partners, employment_type, consent, consent_text)
  select c.id, c.employee_id, c.name, c.phone, 'Pachore', 'Madhya Pradesh', 'tractor', 'used', 'Test tractor', 500000, 300000, true, 'farmer', true, 'test' from public.customers c;
insert into public.gold_leads (customer_id, employee_id, gold_grams, loan_amount, location) select c.id, c.employee_id, 20, 50000, 'X' from public.customers c;
insert into public.notifications (recipient_role, recipient_id, title, body, kind, link) values
  ('customer', 'd0000000-0000-0000-0000-000000000001', 'Old note', 'x', 'message', '/app/customer/finance'),
  ('customer', null, 'For every customer', 'x', 'message', null),
  ('owner', null, 'Owner note', 'x', 'alert', '/app/owner/enquiries'),
  ('employee', 'b0000000-0000-0000-0000-000000000001', 'Employee note', 'x', 'enquiry', '/app/employee/enquiries');

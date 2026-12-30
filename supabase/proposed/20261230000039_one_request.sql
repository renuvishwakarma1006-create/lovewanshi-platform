-- =====================================================================
-- APPLIED to production on 30 December 2026. Apply after 20261230000038_enquiry_details.sql.
--
-- One question to the database instead of 21. After a login, when a dashboard opens and after every saved change the website
-- asked for 21 lists at the same moment. Each question travels from India to the server in Sydney, and 21 at once make each
-- other wait (measured: 0.25 s for one alone, 0.5 to 1.7 s together). my_data() returns the same lists in one answer.
--
--   * It runs with the rights of the person who is signed in (security invoker): the access rules of every table decide,
--     exactly as before, which rows come back. It gives nobody anything new.
--   * Visitors who are not signed in cannot call it.
--   * It only reads. No table, rule or row is changed. The website still works without it (it then asks for the 21 lists).
--
-- Rollback: supabase/proposed/rollback/20261230000039_one_request.sql
-- =====================================================================
begin;
set local lock_timeout = '5s';

create function public.my_data() returns json
language sql stable security invoker set search_path = '' as $$
  select json_build_object(
    'customers', (select coalesce(json_agg(t), '[]') from (select * from public.customers order by joined_at desc limit 5000) t),
    'managers', (select coalesce(json_agg(t), '[]') from (select * from public.managers order by name) t),
    'employees', (select coalesce(json_agg(t), '[]') from (select * from public.employees order by code) t),
    'employee_monthly_metrics', (select coalesce(json_agg(t), '[]') from (select * from public.employee_monthly_metrics limit 5000) t),
    'enquiries', (select coalesce(json_agg(t), '[]') from (select * from public.enquiries order by created_at desc limit 2000) t),
    'follow_ups', (select coalesce(json_agg(t), '[]') from (select * from public.follow_ups order by due_at limit 5000) t),
    'negotiation_notes', (select coalesce(json_agg(t), '[]') from (select * from public.negotiation_notes order by created_at limit 5000) t),
    'interactions', (select coalesce(json_agg(t), '[]') from (select * from public.interactions order by created_at desc limit 3000) t),
    'finance_applications', (select coalesce(json_agg(t), '[]') from (select * from public.finance_applications order by applied_at desc limit 3000) t),
    'finance_documents', (select coalesce(json_agg(t), '[]') from (select * from public.finance_documents limit 5000) t),
    'finance_status_history', (select coalesce(json_agg(t), '[]') from (select * from public.finance_status_history order by created_at limit 5000) t),
    'finance_notes', (select coalesce(json_agg(t), '[]') from (select * from public.finance_notes order by created_at limit 5000) t),
    'service_bookings', (select coalesce(json_agg(t), '[]') from (select b.*, (select json_build_object('vehicle_category', c.vehicle_category) from public.service_categories c where c.id = b.category_id) as category
                                                                 from public.service_bookings b order by b.created_at desc limit 3000) t),
    'gold_leads', (select coalesce(json_agg(t), '[]') from (select * from public.gold_leads order by created_at desc limit 3000) t),
    'notifications', (select coalesce(json_agg(t), '[]') from (select * from public.notifications order by created_at desc limit 200) t),
    'activity_logs', (select coalesce(json_agg(t), '[]') from (select * from public.activity_logs order by created_at desc limit 300) t),
    'employee_daily_activity', (select coalesce(json_agg(t), '[]') from (select * from public.employee_daily_activity order by day desc limit 1000) t),
    'business_monthly', (select coalesce(json_agg(t), '[]') from (select * from public.business_monthly order by month) t),
    'saved_vehicles', (select coalesce(json_agg(t), '[]') from (select vehicle_id from public.saved_vehicles limit 5000) t),
    'finance_enquiries', (select coalesce(json_agg(t), '[]') from (select id, ref, customer_id, employee_id, status, loan_amount, created_at from public.finance_enquiries order by created_at desc limit 3000) t),
    'finance_enquiry_assignments', (select coalesce(json_agg(t), '[]') from (select enquiry_id, partner_id, active from public.finance_enquiry_assignments limit 5000) t)
  )
$$;
comment on function public.my_data() is 'All lists the website needs after a login, in one answer. Runs with the rights of the caller: the row rules of each table decide.';
revoke all on function public.my_data() from public, anon;
grant execute on function public.my_data() to authenticated;
commit;

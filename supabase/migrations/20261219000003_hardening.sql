-- Advisor follow-ups: indexes for foreign keys, one SELECT policy per table, and
-- the finance status RPC limited to signed-in users.

revoke execute on function public.update_finance_status(uuid, public.finance_status, text) from anon;

-- ---------- Covering indexes for foreign keys ----------
create index if not exists enquiries_vehicle_id_idx on public.enquiries (vehicle_id);
create index if not exists follow_ups_customer_id_idx on public.follow_ups (customer_id);
create index if not exists follow_ups_enquiry_id_idx on public.follow_ups (enquiry_id);
create index if not exists gold_leads_bank_id_idx on public.gold_leads (bank_id);
create index if not exists gold_leads_customer_id_idx on public.gold_leads (customer_id);
create index if not exists gold_leads_employee_id_idx on public.gold_leads (employee_id);
create index if not exists negotiation_notes_employee_id_idx on public.negotiation_notes (employee_id);
create index if not exists profiles_bank_id_idx on public.profiles (bank_id);
create index if not exists profiles_customer_id_idx on public.profiles (customer_id);
create index if not exists profiles_employee_id_idx on public.profiles (employee_id);
create index if not exists profiles_manager_id_idx on public.profiles (manager_id);
create index if not exists reviews_customer_id_idx on public.reviews (customer_id);
create index if not exists saved_vehicles_vehicle_id_idx on public.saved_vehicles (vehicle_id);
create index if not exists service_requests_customer_id_idx on public.service_requests (customer_id);

-- ---------- Owner write policies no longer overlap the SELECT policies ----------
-- vehicles
drop policy "owner manages vehicles" on public.vehicles;
create policy "owner inserts vehicles" on public.vehicles for insert to authenticated with check ((select private.is_owner()));
create policy "owner updates vehicles" on public.vehicles for update to authenticated using ((select private.is_owner())) with check ((select private.is_owner()));
create policy "owner deletes vehicles" on public.vehicles for delete to authenticated using ((select private.is_owner()));
-- banks
drop policy "owner manages banks" on public.banks;
create policy "owner inserts banks" on public.banks for insert to authenticated with check ((select private.is_owner()));
create policy "owner updates banks" on public.banks for update to authenticated using ((select private.is_owner())) with check ((select private.is_owner()));
create policy "owner deletes banks" on public.banks for delete to authenticated using ((select private.is_owner()));
-- managers
drop policy "owner manages managers" on public.managers;
create policy "owner inserts managers" on public.managers for insert to authenticated with check ((select private.is_owner()));
create policy "owner updates managers" on public.managers for update to authenticated using ((select private.is_owner())) with check ((select private.is_owner()));
create policy "owner deletes managers" on public.managers for delete to authenticated using ((select private.is_owner()));
-- employees (owner or the manager of that team)
drop policy "owner manages employees" on public.employees;
drop policy "manager adds to own team" on public.employees;
drop policy "manager updates own team" on public.employees;
create policy "owner or team manager inserts employees" on public.employees for insert to authenticated
  with check ((select private.is_owner()) or manager_id = (select private.my_manager_id()));
create policy "owner or team manager updates employees" on public.employees for update to authenticated
  using ((select private.is_owner()) or manager_id = (select private.my_manager_id()))
  with check ((select private.is_owner()) or manager_id = (select private.my_manager_id()));
create policy "owner deletes employees" on public.employees for delete to authenticated using ((select private.is_owner()));
-- saved vehicles
drop policy "customer manages own saved vehicles" on public.saved_vehicles;
drop policy "owner sees saved vehicles" on public.saved_vehicles;
create policy "saved vehicles visible to customer and owner" on public.saved_vehicles for select to authenticated
  using (customer_id = (select private.my_customer_id()) or (select private.is_owner()));
create policy "customer saves vehicles" on public.saved_vehicles for insert to authenticated with check (customer_id = (select private.my_customer_id()));
create policy "customer removes saved vehicles" on public.saved_vehicles for delete to authenticated using (customer_id = (select private.my_customer_id()));
-- performance tables
drop policy "owner manages metrics" on public.employee_monthly_metrics;
create policy "owner inserts metrics" on public.employee_monthly_metrics for insert to authenticated with check ((select private.is_owner()));
create policy "owner updates metrics" on public.employee_monthly_metrics for update to authenticated using ((select private.is_owner())) with check ((select private.is_owner()));
create policy "owner deletes metrics" on public.employee_monthly_metrics for delete to authenticated using ((select private.is_owner()));
drop policy "owner manages daily activity" on public.employee_daily_activity;
create policy "owner inserts daily activity" on public.employee_daily_activity for insert to authenticated with check ((select private.is_owner()));
create policy "owner updates daily activity" on public.employee_daily_activity for update to authenticated using ((select private.is_owner())) with check ((select private.is_owner()));
create policy "owner deletes daily activity" on public.employee_daily_activity for delete to authenticated using ((select private.is_owner()));
drop policy "owner manages business figures" on public.business_monthly;
create policy "owner inserts business figures" on public.business_monthly for insert to authenticated with check ((select private.is_owner()));
create policy "owner updates business figures" on public.business_monthly for update to authenticated using ((select private.is_owner())) with check ((select private.is_owner()));
create policy "owner deletes business figures" on public.business_monthly for delete to authenticated using ((select private.is_owner()));

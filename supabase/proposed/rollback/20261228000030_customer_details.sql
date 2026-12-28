-- Takes back 20261228000030_customer_details.sql. It stops when customer details were already typed in,
-- so nothing is lost by accident; download the customer Excel first and empty the boxes to continue.
begin;
set local lock_timeout = '5s';
do $$ begin
  if exists (select 1 from public.customers where coalesce(father_name, address, village, tehsil, district, state, pincode) is not null)
     or exists (select 1 from public.enquiries where promised_on is not null) then
    raise exception 'Customer details are not empty: export them before removing the columns';
  end if;
end $$;
drop function public.save_my_details(jsonb), public.edit_my_request(text, uuid, jsonb), public.cancel_my_request(text, uuid, text), public.move_clients(uuid, uuid, uuid);
drop function private.request_changed(uuid, uuid, text, text, public.notification_kind, text, text), private.form_amount(text, text, numeric), private.tidy(text, int);
alter table public.customers drop column father_name, drop column address, drop column village, drop column tehsil, drop column district, drop column state, drop column pincode;
alter table public.enquiries drop column promised_on;
notify pgrst, 'reload schema';
commit;

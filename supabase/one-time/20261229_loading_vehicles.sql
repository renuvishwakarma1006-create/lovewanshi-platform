-- DONE on 29 December 2026, asked for by the owner: the vehicle category "Pickup" is called "Loading vehicles".
-- Only the name and the line below it change; the address /service/pickups and all bookings stay.
-- Undo: update public.service_categories set name = 'Pickup vehicles', tagline = 'Pickups and light commercial vehicles' where slug = 'pickups';
do $$
declare n int;
begin
  update public.service_categories set name = 'Loading vehicles', tagline = 'Loading vehicles and light commercial vehicles' where slug = 'pickups' and name = 'Pickup vehicles';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'The category was not found or has the new name already'; end if;
end $$;

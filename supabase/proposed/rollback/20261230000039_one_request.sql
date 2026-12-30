-- =====================================================================
-- ROLLBACK of 20261230000039_one_request.sql. The website then asks for the 21 lists one by one again.
-- =====================================================================
begin;
set local lock_timeout = '5s';
drop function public.my_data();
commit;

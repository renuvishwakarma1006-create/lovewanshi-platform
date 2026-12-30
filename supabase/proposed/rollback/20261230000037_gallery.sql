-- ROLLBACK of 20261230000037_gallery.sql. The list of gallery photos is lost; the picture files stay in the store.
begin;
set local lock_timeout = '5s';
drop table public.gallery_photos;
commit;

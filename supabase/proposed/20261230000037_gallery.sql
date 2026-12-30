-- =====================================================================
-- APPLIED to production on 30 December 2026. Apply after 20261230000036_rc_facilities.sql.
--
-- The photo gallery of the website: vehicles handed over, proud moments, achievements.
--   * The owner and the managers add, change, hide and delete photos. Everybody can look at the published ones.
--   * The pictures are kept in the public store "catalog-media" (folder gallery/), where the owner and the managers may
--     already add vehicle photos.
--   * No existing row or rule is changed by this file.
--
-- Rollback: supabase/proposed/rollback/20261230000037_gallery.sql
-- =====================================================================
begin;
set local lock_timeout = '5s';
create table public.gallery_photos (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('sale', 'moment', 'achievement')),
  title text not null check (char_length(trim(title)) between 2 and 120),
  caption text check (char_length(caption) <= 500),
  happened_on date check (happened_on between date '1950-01-01' and date '2100-12-31'),
  photo_url text not null check (photo_url ~ '^https?://[^/\s"''<>]+/storage/v1/object/public/catalog-media/gallery/[^\s"''<>]+$' and char_length(photo_url) <= 500),
  thumb_url text not null check (thumb_url ~ '^https?://[^/\s"''<>]+/storage/v1/object/public/catalog-media/gallery/[^\s"''<>]+$' and char_length(thumb_url) <= 500),
  width integer not null default 4 check (width between 1 and 10000),
  height integer not null default 3 check (height between 1 and 10000),
  sort integer not null default 0,                 -- higher comes first; equal: the newest first
  published boolean not null default true,
  created_at timestamptz not null default now()
);
create index gallery_photos_order_idx on public.gallery_photos (sort desc, created_at desc) where published;
comment on table public.gallery_photos is 'Photo gallery of the website. Written by the owner and the managers.';
alter table public.gallery_photos enable row level security;
revoke all on public.gallery_photos from public, anon, authenticated;
grant select on public.gallery_photos to anon;
grant select, insert, update, delete on public.gallery_photos to authenticated;
create policy "gallery: everybody sees published photos" on public.gallery_photos for select to anon, authenticated using (published);
create policy "gallery: owner and managers see all" on public.gallery_photos for select to authenticated using ((select private.is_owner_or_manager()));
create policy "gallery: owner and managers add" on public.gallery_photos for insert to authenticated with check ((select private.is_owner_or_manager()));
create policy "gallery: owner and managers change" on public.gallery_photos for update to authenticated using ((select private.is_owner_or_manager())) with check ((select private.is_owner_or_manager()));
create policy "gallery: owner and managers delete" on public.gallery_photos for delete to authenticated using ((select private.is_owner_or_manager()));
commit;
